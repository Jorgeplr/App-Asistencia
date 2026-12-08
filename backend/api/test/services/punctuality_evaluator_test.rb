require "test_helper"

class PunctualityEvaluatorTest < ActiveSupport::TestCase
  setup do
    @schedule = create_schedule(tolerance_min: 5)
    @employee = create_employee(work_schedule: @schedule)
  end

  def evaluate(kind, at, employee: @employee)
    record = employee.attendance_records.new(site: employee.site, kind: kind, captured_at: gye(at))
    PunctualityEvaluator.new(record).call
    record
  end

  test "entry within the tolerance is on time" do
    record = evaluate("check_in", "2026-12-07 08:05:59")
    assert_equal ["on_time", 0], [record.punctuality, record.punctuality_min]
    assert_equal gye("2026-12-07 08:00"), record.scheduled_at
  end

  test "entry past the tolerance counts the full delay" do
    record = evaluate("check_in", "2026-12-07 08:12:30")
    assert_equal ["late", 12], [record.punctuality, record.punctuality_min]
  end

  test "uses the site time zone, not UTC" do
    # 13:10 UTC = 08:10 en Guayaquil (UTC-5).
    record = @employee.attendance_records.new(site: @employee.site, kind: "check_in", captured_at: Time.utc(2026, 12, 7, 13, 10))
    PunctualityEvaluator.new(record).call
    assert_equal ["late", 10], [record.punctuality, record.punctuality_min]
  end

  test "leaving before the end is an early leave from the first minute" do
    record = evaluate("check_out", "2026-12-07 16:58:00")
    assert_equal ["early_leave", 2], [record.punctuality, record.punctuality_min]
    assert_equal "on_time", evaluate("check_out", "2026-12-07 17:00:00").punctuality
  end

  test "lunch return is measured against the time actually taken" do
    build_record(@employee, kind: "lunch_out", captured_at: gye("2026-12-07 12:30"))
    assert_equal "on_time", evaluate("lunch_in", "2026-12-07 13:34").punctuality
    record = evaluate("lunch_in", "2026-12-07 13:50")
    assert_equal ["lunch_exceeded", 20], [record.punctuality, record.punctuality_min]
    assert_equal gye("2026-12-07 13:30"), record.scheduled_at
  end

  test "lunch return without a lunch out is compared with the end of lunch" do
    record = evaluate("lunch_in", "2026-12-07 14:10")
    assert_equal ["lunch_exceeded", 10], [record.punctuality, record.punctuality_min]
  end

  test "a rejected lunch out is ignored" do
    build_record(@employee, kind: "lunch_out", captured_at: gye("2026-12-07 12:00"), status: "rejected")
    assert_equal "on_time", evaluate("lunch_in", "2026-12-07 14:00").punctuality
  end

  test "days off and lunch on a day without lunch are unscheduled" do
    assert_equal "unscheduled", evaluate("check_in", "2026-12-06 09:00").punctuality # domingo
    assert_equal "unscheduled", evaluate("lunch_out", "2026-12-12 10:00").punctuality # sábado sin almuerzo
  end

  test "employees without a schedule get no punctuality" do
    record = evaluate("check_in", "2026-12-07 10:00", employee: create_employee)
    assert_nil record.punctuality
    assert_nil record.scheduled_at
  end

  test "marks on a holiday are unscheduled" do
    Holiday.create!(date: Date.new(2026, 12, 7), name: "Feriado de prueba")
    record = evaluate("check_in", "2026-12-07 08:30")
    assert_equal ["unscheduled", 0], [record.punctuality, record.punctuality_min]
  end

  test "uses the schedule in force on the mark's date" do
    @employee.update!(work_schedule: nil, schedule_effective_from: "2026-12-08")
    assert_equal "late", evaluate("check_in", "2026-12-07 08:30").punctuality
    assert_nil evaluate("check_in", "2026-12-08 08:30").punctuality
  end
end
