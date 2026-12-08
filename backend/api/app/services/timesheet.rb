# Reporte de horas: una fila por empleado y día (zona de su sede) con sus marcas válidas, horas trabajadas,
# atrasos y faltas. Las marcas rechazadas no cuentan. Usa la puntualidad guardada en cada marcación.
class Timesheet
  MAX_DAYS = 62

  STATUS_LABELS = {
    "complete" => "Completo", "incomplete" => "Incompleto", "in_progress" => "En curso",
    "absent" => "Falta", "unscheduled" => "Fuera de horario"
  }.freeze

  Day = Struct.new(:employee, :date, :schedule_day, :records, :status, keyword_init: true) do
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
      return "Sin horario" unless employee.work_schedule
      return "Libre" unless schedule_day

      schedule_day.label
    end

    private

    def minutes_if(record, punctuality)
      record&.punctuality == punctuality ? record.punctuality_min.to_i : 0
    end
  end

  Total = Struct.new(:employee, :days_worked, :worked_min, :late_count, :late_min, :lunch_exceeded_min,
                     :early_leave_min, :absences, keyword_init: true)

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
        absences: rows.count { |d| d.status == "absent" }
      )
    end
  end

  private

  def employees
    scope = Employee.includes(:site, work_schedule: :days).order(:last_name, :first_name)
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

    staff.flat_map do |employee|
      tz = employee.site.time_zone
      by_date = (records[employee.id] || []).group_by { |r| r.captured_at.in_time_zone(tz).to_date }
      next [] if !employee.active? && by_date.empty?

      (@from..@to).filter_map { |date| build_day(employee, date, by_date[date] || [], tz) }
    end
  end

  def build_day(employee, date, records, tz)
    schedule_day = employee.work_schedule&.day_for(date.wday)
    status = day_status(employee, date, schedule_day, records, tz)
    return nil unless status

    Day.new(employee: employee, date: date, schedule_day: schedule_day, records: records, status: status)
  end

  def day_status(employee, date, schedule_day, records, tz)
    if records.empty?
      return nil unless schedule_day && ended?(date, schedule_day.end_min, tz)

      return "absent"
    end
    return "unscheduled" if employee.work_schedule && schedule_day.nil?

    day = Day.new(records: records)
    return "complete" if day.check_in && day.check_out
    return "in_progress" if day.check_in && !ended?(date, schedule_day&.end_min || (24 * 60) - 1, tz)

    "incomplete"
  end

  def ended?(date, end_min, tz)
    @now > WorkScheduleDay.at(date, end_min, tz)
  end
end
