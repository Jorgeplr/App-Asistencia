require "test_helper"

class TimesheetTest < ActiveSupport::TestCase
  setup do
    @schedule = create_schedule(tolerance_min: 5)
    @employee = create_employee(first_name: "Luis", work_schedule: @schedule)
  end

  def mark(kind, at, **attrs)
    record = build_record(@employee, kind: kind, captured_at: gye(at), status: "verified", **attrs)
    PunctualityEvaluator.new(record).call
    record.save!
    record
  end

  def sheet(from, to, now: gye("2026-12-09 20:00"), **opts)
    Timesheet.new(from: Date.parse(from), to: Date.parse(to), now: now, **opts)
  end

  test "computes worked hours minus lunch, delays and status" do
    mark("check_in", "2026-12-07 08:12")
    mark("lunch_out", "2026-12-07 13:00")
    mark("lunch_in", "2026-12-07 14:20")
    mark("check_out", "2026-12-07 16:50")

    day = sheet("2026-12-07", "2026-12-07").days.sole
    assert_equal "complete", day.status
    assert_equal 80, day.lunch_taken_min
    assert_equal (8 * 60 + 38) - 80, day.worked_min
    assert_equal 12, day.late_min
    assert_equal 20, day.lunch_exceeded_min
    assert_equal 10, day.early_leave_min
    assert_equal "08:00–17:00 · alm. 13:00–14:00", day.schedule_label
  end

  test "past working days without marks are absences; days off and future days are skipped" do
    mark("check_in", "2026-12-07 08:00")
    mark("check_out", "2026-12-07 17:00")
    # lun 7 completo, mar 8 falta, mié 9 aún no termina (now = 9 a las 16:00), dom 6 libre.
    days = sheet("2026-12-06", "2026-12-09", now: gye("2026-12-09 16:00")).days
    assert_equal [["2026-12-07", "complete"], ["2026-12-08", "absent"]], days.map { |d| [d.date.iso8601, d.status] }
  end

  test "rejected marks do not count and a missing exit is incomplete" do
    mark("check_in", "2026-12-07 08:00")
    mark("check_out", "2026-12-07 17:00", status: "rejected")
    day = sheet("2026-12-07", "2026-12-07").days.sole
    assert_equal "incomplete", day.status
    assert_nil day.worked_min
  end

  test "today with an entry and no exit is in progress" do
    mark("check_in", "2026-12-09 08:00")
    day = sheet("2026-12-09", "2026-12-09", now: gye("2026-12-09 10:00")).days.sole
    assert_equal "in_progress", day.status
  end

  test "marks on a day off are flagged as outside the schedule" do
    mark("check_in", "2026-12-06 09:00")
    mark("check_out", "2026-12-06 12:00")
    day = sheet("2026-12-06", "2026-12-06").days.sole
    assert_equal "unscheduled", day.status
    assert_equal 180, day.worked_min
  end

  test "totals add up per employee and respect filters" do
    mark("check_in", "2026-12-07 08:10")
    mark("check_out", "2026-12-07 17:00")
    other = create_employee(work_schedule: @schedule, site: create_site)
    timesheet = sheet("2026-12-07", "2026-12-08")
    total = timesheet.totals.find { |t| t.employee == @employee }
    assert_equal [1, 530, 1, 10, 1], [total.days_worked, total.worked_min, total.late_count, total.late_min, total.absences]
    assert_equal 2, timesheet.totals.find { |t| t.employee == other }.absences

    filtered = sheet("2026-12-07", "2026-12-08", site_id: @employee.site_id)
    assert_equal [@employee], filtered.totals.map(&:employee)
  end

  test "employees without schedule only appear on days they marked" do
    free = create_employee
    build_record(free, kind: "check_in", captured_at: gye("2026-12-07 09:00"), status: "verified")
    rows = sheet("2026-12-07", "2026-12-08", employee_id: free.id).days
    assert_equal ["2026-12-07"], rows.map { |d| d.date.iso8601 }
    assert_equal "Sin horario", rows.first.schedule_label
  end

  test "holidays and justified absences are not absences; working a holiday is flagged" do
    Holiday.create!(date: Date.new(2026, 12, 8), name: "Inmaculada")
    Absence.create!(employee: @employee, kind: "medical", starts_on: Date.new(2026, 12, 9), ends_on: Date.new(2026, 12, 9))
    other = create_employee(first_name: "Zoe", work_schedule: @schedule)
    build_record(other, kind: "check_in", captured_at: gye("2026-12-08 08:00"), status: "verified")

    days = sheet("2026-12-08", "2026-12-09", now: gye("2026-12-10 08:00")).days
    luis = days.select { |d| d.employee == @employee }
    assert_equal [%w[2026-12-08 holiday], %w[2026-12-09 justified]], luis.map { |d| [d.date.iso8601, d.status] }
    assert_equal "Feriado: Inmaculada", luis.first.schedule_label
    assert_equal "Permiso médico", luis.last.note

    zoe = days.detect { |d| d.employee == other && d.date == Date.new(2026, 12, 8) }
    assert_equal "unscheduled", zoe.status
    assert_equal "Trabajó en feriado", zoe.note

    total = sheet("2026-12-08", "2026-12-09", now: gye("2026-12-10 08:00"), employee_id: @employee.id).totals.sole
    assert_equal [0, 1], [total.absences, total.justified]
  end

  test "uses the schedule in force on each date" do
    weekend = WorkSchedule.new(name: "Fin de semana", tolerance_min: 0)
    weekend.assign_days("6" => { "enabled" => "1", "start" => "09:00", "end" => "13:00" },
                        "0" => { "enabled" => "1", "start" => "09:00", "end" => "13:00" })
    weekend.save!
    @employee.update!(work_schedule: weekend, schedule_effective_from: "2026-12-09")

    days = sheet("2026-12-07", "2026-12-13", now: gye("2026-12-14 08:00")).days
    # Lun 7 y mar 8 con Oficina (faltas); desde el mié 9 solo sábado y domingo.
    assert_equal %w[2026-12-07 2026-12-08 2026-12-12 2026-12-13], days.map { |d| d.date.iso8601 }
    assert_equal "09:00–13:00", days.last.schedule_label
  end
end
