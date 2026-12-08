# Reporte de horas: una fila por empleado y día (zona de su sede) con sus marcas válidas, horas trabajadas,
# atrasos y faltas. Las marcas rechazadas no cuentan. Usa la puntualidad guardada en cada marcación, el horario
# vigente de cada fecha (historial), los feriados y las ausencias justificadas.
class Timesheet
  MAX_DAYS = 62

  STATUS_LABELS = {
    "complete" => "Completo", "incomplete" => "Incompleto", "in_progress" => "En curso",
    "absent" => "Falta", "unscheduled" => "Fuera de horario", "justified" => "Justificada", "holiday" => "Feriado"
  }.freeze

  # schedule: horario vigente esa fecha; schedule_day: el día laborable (nil si libre o feriado).
  Day = Struct.new(:employee, :date, :schedule, :schedule_day, :holiday, :absence, :records, :status,
                   keyword_init: true) do
    def first_of(kind) = records.detect { |r| r.kind == kind }
    def check_in = first_of("check_in")
    def lunch_out = first_of("lunch_out")
    def check_out = records.reverse.detect { |r| r.kind == "check_out" }

    def lunch_in
      out = lunch_out
      records.detect { |r| r.kind == "lunch_in" && (out.nil? || r.captured_at > out.captured_at) }
    end

    def lunch_taken_min
      return 0 unless lunch_out && lunch_in

      ((lunch_in.captured_at - lunch_out.captured_at) / 60).floor
    end

    # Primera entrada → última salida, menos el almuerzo tomado. nil si falta la entrada o la salida.
    def worked_min
      return nil unless check_in && check_out && check_out.captured_at > check_in.captured_at

      [((check_out.captured_at - check_in.captured_at) / 60).floor - lunch_taken_min, 0].max
    end

    def late_min = minutes_if(check_in, "late")
    def lunch_exceeded_min = minutes_if(lunch_in, "lunch_exceeded")
    def early_leave_min = minutes_if(check_out, "early_leave")

    def schedule_label
      return "Feriado: #{holiday.name}" if holiday
      return "Sin horario" unless schedule
      return "Libre" unless schedule_day

      schedule_day.label
    end

    # Novedad del día que no es puntualidad: feriado trabajado o ausencia registrada.
    def note
      return "Trabajó en feriado" if holiday && records.any?
      return absence.kind_label if absence

      nil
    end

    private

    def minutes_if(record, punctuality)
      record&.punctuality == punctuality ? record.punctuality_min.to_i : 0
    end
  end

  Total = Struct.new(:employee, :days_worked, :worked_min, :late_count, :late_min, :lunch_exceeded_min,
                     :early_leave_min, :absences, :justified, keyword_init: true)

  attr_reader :from, :to

  def initialize(from:, to:, site_id: nil, employee_id: nil, now: Time.current)
    @from = from
    @to = to
    @site_id = site_id.presence
    @employee_id = employee_id.presence
    @now = now
  end

  def days
    @days ||= build_days
  end

  def totals
    @totals ||= days.group_by(&:employee).map do |employee, rows|
      Total.new(
        employee: employee,
        days_worked: rows.count { |d| d.records.any? },
        worked_min: rows.sum { |d| d.worked_min.to_i },
        late_count: rows.count { |d| d.late_min.positive? },
        late_min: rows.sum(&:late_min),
        lunch_exceeded_min: rows.sum(&:lunch_exceeded_min),
        early_leave_min: rows.sum(&:early_leave_min),
        absences: rows.count { |d| d.status == "absent" },
        justified: rows.count { |d| d.status == "justified" }
      )
    end
  end

  private

  def employees
    scope = Employee.includes(:site, work_schedule: :days, schedule_assignments: { work_schedule: :days })
                    .order(:last_name, :first_name)
    scope = scope.where(site_id: @site_id) if @site_id
    scope = scope.where(id: @employee_id) if @employee_id
    scope.to_a
  end

  def build_days
    staff = employees
    # Margen de un día a cada lado: cada empleado agrupa por la fecha local de su sede.
    window = (@from - 1).beginning_of_day..(@to + 1).end_of_day
    records = AttendanceRecord.where(employee_id: staff.map(&:id), captured_at: window)
                              .where.not(status: "rejected").includes(:site).order(:captured_at, :id)
                              .group_by(&:employee_id)
    @holidays = Holiday.where(date: @from..@to).group_by(&:date)
    @absences = Absence.where(employee_id: staff.map(&:id)).overlapping(@from, @to).group_by(&:employee_id)

    staff.flat_map do |employee|
      tz = employee.site.time_zone
      by_date = (records[employee.id] || []).group_by { |r| r.captured_at.in_time_zone(tz).to_date }
      next [] if !employee.active? && by_date.empty?

      (@from..@to).filter_map { |date| build_day(employee, date, by_date[date] || [], tz) }
    end
  end

  def build_day(employee, date, records, tz)
    schedule = employee.work_schedule_on(date)
    workday = schedule&.day_for(date.wday)
    holiday = holiday_for(employee, date)
    absence = (@absences[employee.id] || []).detect { |a| a.covers?(date) }
    day = Day.new(employee: employee, date: date, schedule: schedule, schedule_day: (workday unless holiday),
                  holiday: holiday, absence: absence, records: records)
    day.status = day_status(day, workday, tz)
    day.status && day
  end

  # Sin marcas solo se listan los días laborables: feriado, ausencia justificada o falta (si ya terminó).
  def day_status(day, workday, tz)
    records = day.records
    date = day.date
    if records.empty?
      return nil unless workday
      return "holiday" if day.holiday
      return "justified" if day.absence

      return ended?(date, workday.end_min, tz) ? "absent" : nil
    end
    return "unscheduled" if day.schedule && day.schedule_day.nil?

    return "complete" if day.check_in && day.check_out
    return "in_progress" if day.check_in && !ended?(date, day.schedule_day&.end_min || (24 * 60) - 1, tz)

    "incomplete"
  end

  def holiday_for(employee, date)
    (@holidays[date] || []).select { |h| h.site_id.nil? || h.site_id == employee.site_id }.min_by { |h| h.site_id ? 0 : 1 }
  end

  def ended?(date, end_min, tz)
    @now > WorkScheduleDay.at(date, end_min, tz)
  end
end
