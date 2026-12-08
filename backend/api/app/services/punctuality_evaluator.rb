# Califica una marcación contra el horario vigente del empleado ese día, en la zona de su sede, y guarda la
# instantánea (punctuality, punctuality_min, scheduled_at). Sin horario no hace nada. Un feriado es día libre.
# No cambia el estado de la marcación.
class PunctualityEvaluator
  def initialize(record)
    @record = record
  end

  def call
    tz = @record.time_zone
    local = @record.captured_at.in_time_zone(tz)
    date = local.to_date
    employee = @record.employee
    schedule = employee&.work_schedule_on(date)
    return @record.assign_attributes(punctuality: nil, punctuality_min: nil, scheduled_at: nil) unless schedule

    day = employee.holiday_on(date) ? nil : schedule.day_for(local.wday)
    return mark("unscheduled", 0, nil) unless day

    case @record.kind
    when "check_in" then late_check(WorkScheduleDay.at(date, day.start_min, tz), local, schedule.tolerance_min, "late")
    when "check_out" then early_check(WorkScheduleDay.at(date, day.end_min, tz), local)
    when "lunch_out"
      day.lunch? ? mark("on_time", 0, WorkScheduleDay.at(date, day.lunch_start_min, tz)) : mark("unscheduled", 0, nil)
    when "lunch_in"
      return mark("unscheduled", 0, nil) unless day.lunch?

      lunch_out = previous_lunch_out(date, tz)
      expected = lunch_out ? lunch_out.captured_at.in_time_zone(tz) + day.lunch_minutes.minutes
                           : WorkScheduleDay.at(date, day.lunch_end_min, tz)
      late_check(expected, local, schedule.tolerance_min, "lunch_exceeded")
    end
    @record
  end

  private

  def late_check(expected, local, tolerance, late_status)
    minutes = whole_minutes(local - expected)
    minutes > tolerance ? mark(late_status, minutes, expected) : mark("on_time", 0, expected)
  end

  def early_check(expected, local)
    minutes = whole_minutes(expected - local)
    minutes.positive? ? mark("early_leave", minutes, expected) : mark("on_time", 0, expected)
  end

  def whole_minutes(seconds)
    (seconds / 60).floor
  end

  def mark(status, minutes, scheduled_at)
    @record.assign_attributes(punctuality: status, punctuality_min: minutes, scheduled_at: scheduled_at)
  end

  # Salida a almuerzo válida del mismo día, anterior a este regreso.
  def previous_lunch_out(date, tz)
    range = tz.local(date.year, date.month, date.day).beginning_of_day...@record.captured_at
    @record.employee.attendance_records.where(kind: "lunch_out", captured_at: range)
           .where.not(status: "rejected").where.not(id: @record.id).order(:captured_at).last
  end
end
