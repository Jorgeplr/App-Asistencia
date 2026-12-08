require "test_helper"

class WorkScheduleTest < ActiveSupport::TestCase
  test "stores days in minutes and summarizes the week" do
    schedule = create_schedule(name: "Oficina")
    monday = schedule.day_for(1)
    assert_equal [480, 1020, 780, 840], [monday.start_min, monday.end_min, monday.lunch_start_min, monday.lunch_end_min]
    assert_equal "08:00", monday.start
    assert_nil schedule.day_for(0)
    assert_equal "L-V 08:00–17:00 · alm. 13:00–14:00; S 08:00–12:00", schedule.summary
  end

  test "requires at least one working day" do
    schedule = WorkSchedule.new(name: "Vacío")
    schedule.assign_days({})
    refute schedule.save
    assert_includes schedule.errors.full_messages, "Marca al menos un día laborable."
  end

  test "validates the order of the hours with readable messages" do
    schedule = WorkSchedule.new(name: "Malo")
    schedule.assign_days("1" => { "enabled" => "1", "start" => "17:00", "end" => "08:00" },
                         "2" => { "enabled" => "1", "start" => "08:00", "end" => "17:00", "lunch_start" => "13:00" },
                         "3" => { "enabled" => "1", "start" => "08:00", "end" => "12:00", "lunch_start" => "12:30", "lunch_end" => "13:00" },
                         "4" => { "enabled" => "1", "start" => "", "end" => "17:00" })
    refute schedule.save
    messages = schedule.errors.full_messages
    assert_includes messages, "Lunes: la salida debe ser después de la entrada."
    assert_includes messages, "Martes: completa el inicio y el fin del almuerzo, o deja ambos vacíos."
    assert_includes messages, "Miércoles: el almuerzo debe estar dentro de la jornada y terminar después de empezar."
    assert_includes messages, "Jueves: completa la hora de entrada y de salida."
  end

  test "editing days updates, adds and removes rows" do
    schedule = create_schedule
    schedule.assign_days("1" => { "enabled" => "1", "start" => "09:00", "end" => "18:00" },
                         "0" => { "enabled" => "1", "start" => "10:00", "end" => "14:00" })
    assert schedule.save
    schedule.reload
    assert_equal [0, 1], schedule.days.map(&:wday)
    assert_equal "09:00", schedule.day_for(1).start
    refute schedule.day_for(1).lunch?
  end

  test "a schedule in use cannot be deleted" do
    schedule = create_schedule
    create_employee(work_schedule: schedule)
    refute schedule.destroy
    assert schedule.errors[:base].any?
  end

  test "tolerance must be between 0 and 120" do
    schedule = create_schedule
    schedule.tolerance_min = 121
    refute schedule.valid?
  end
end
