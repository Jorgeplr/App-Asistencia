require "test_helper"

# Historial de horarios (ScheduleAssignment) y días no laborables del empleado.
class ScheduleHistoryTest < ActiveSupport::TestCase
  setup do
    @office = create_schedule(name: "Oficina")
    @morning = create_schedule(name: "Mañana")
    @employee = create_employee(work_schedule: @office)
  end

  test "the first schedule applies since forever" do
    assignment = @employee.schedule_assignments.sole
    assert_nil assignment.effective_from
    assert_equal @office, @employee.work_schedule_on(Date.new(2020, 1, 1))
  end

  test "changing the schedule keeps past days with the previous one" do
    travel_to gye("2026-12-10 09:00") do
      @employee.update!(work_schedule: @morning)
    end
    @employee.reload
    assert_equal [nil, Date.new(2026, 12, 10)], @employee.schedule_assignments.map(&:effective_from)
    assert_equal @office, @employee.work_schedule_on(Date.new(2026, 12, 9))
    assert_equal @morning, @employee.work_schedule_on(Date.new(2026, 12, 10))
  end

  test "an explicit effective date, removal and blank date replacing the whole history" do
    @employee.update!(work_schedule: @morning, schedule_effective_from: "2026-12-14")
    @employee.update!(work_schedule: nil, schedule_effective_from: "2026-12-20")
    @employee.reload
    assert_nil @employee.work_schedule_on(Date.new(2026, 12, 21))
    assert_equal @morning, @employee.work_schedule_on(Date.new(2026, 12, 15))

    # Una fecha anterior reemplaza las asignaciones de esa fecha en adelante.
    @employee.update!(work_schedule: @office, schedule_effective_from: "2026-12-14")
    assert_equal [nil, Date.new(2026, 12, 14)], @employee.reload.schedule_assignments.map(&:effective_from)

    @employee.update!(work_schedule: @morning, schedule_effective_from: "")
    assert_equal [[nil, @morning.id]], @employee.reload.schedule_assignments.map { |a| [a.effective_from, a.work_schedule_id] }
  end

  test "rejects an invalid effective date" do
    refute @employee.update(work_schedule: @morning, schedule_effective_from: "mañana")
    assert_includes @employee.errors[:schedule_effective_from], "no es una fecha válida"
  end

  test "a schedule used in someone's history cannot be deleted" do
    @employee.update!(work_schedule: @morning, schedule_effective_from: "2026-12-14")
    refute @office.destroy
    assert WorkSchedule.exists?(@office.id)
  end

  test "holidays make the day a day off; local holidays only for their site" do
    other_site = create_site
    Holiday.create!(date: Date.new(2026, 12, 25), name: "Navidad")
    Holiday.create!(date: Date.new(2026, 12, 7), name: "Fiesta local", site: other_site)

    assert_nil @employee.schedule_day_on(Date.new(2026, 12, 25)) # viernes feriado
    assert_equal "Navidad", @employee.holiday_on(Date.new(2026, 12, 25)).name
    assert_not_nil @employee.schedule_day_on(Date.new(2026, 12, 7)) # feriado de otra sede
  end
end
