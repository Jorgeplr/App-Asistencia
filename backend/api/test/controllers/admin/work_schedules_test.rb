require "test_helper"

class Admin::WorkSchedulesTest < ActionDispatch::IntegrationTest
  setup do
    AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    post admin_session_path, params: { email: "rrhh@empresa.com", password: "supersecreta" }
  end

  def days(overrides = {})
    base = (1..5).to_h { |w| [w.to_s, { enabled: "1", start: "08:00", end: "17:00", lunch_start: "13:00", lunch_end: "14:00" }] }
    (0..6).to_h { |w| [w.to_s, { enabled: "0" }] }.merge(base).merge(overrides)
  end

  test "new form suggests monday to friday with lunch" do
    get new_admin_work_schedule_path
    assert_response :success
    assert_select "nav a[href=?][aria-current=page]", admin_work_schedules_path
    assert_select ".schedule-row[data-day='1'] input[type=checkbox][role=switch][checked]"
    assert_select "#day_1_start[value='08:00'][required]"
    assert_select "#day_1_lunch_start[value='13:00']"
    assert_select ".schedule-row[data-day='0'] input[type=checkbox][checked]", 0
    assert_select "#day_0_start[disabled]"
    assert_select "button[data-copy-monday]"
  end

  test "creates a schedule with different hours per day" do
    assert_difference -> { WorkSchedule.count }, 1 do
      post admin_work_schedules_path, params: { work_schedule: {
        name: "Oficina", tolerance_min: "10", days: days("6" => { enabled: "1", start: "08:00", end: "12:00" })
      } }
    end
    assert_redirected_to admin_work_schedules_path
    schedule = WorkSchedule.find_by!(name: "Oficina")
    assert_equal 10, schedule.tolerance_min
    assert_equal [1, 2, 3, 4, 5, 6], schedule.days.map(&:wday)
    refute schedule.day_for(6).lunch?

    follow_redirect!
    assert_select "td", text: "L-V 08:00–17:00 · alm. 13:00–14:00; S 08:00–12:00"
  end

  test "invalid hours re-render with readable errors and keep the input" do
    post admin_work_schedules_path, params: { work_schedule: {
      name: "Malo", tolerance_min: "5", days: days("1" => { enabled: "1", start: "17:00", end: "08:00" })
    } }
    assert_response :unprocessable_entity
    assert_select ".error-summary li", text: "Lunes: la salida debe ser después de la entrada."
    assert_select "#day_1_start[value='17:00']"
  end

  test "updating turns a day off" do
    schedule = create_schedule
    patch admin_work_schedule_path(schedule), params: { work_schedule: {
      name: schedule.name, tolerance_min: "5", days: days("5" => { enabled: "0" })
    } }
    assert_redirected_to admin_work_schedules_path
    assert_nil schedule.reload.day_for(5)
    assert_nil schedule.day_for(6)
  end

  test "a schedule with employees cannot be deleted" do
    schedule = create_schedule
    create_employee(work_schedule: schedule)
    assert_no_difference -> { WorkSchedule.count } do
      delete admin_work_schedule_path(schedule)
    end
    assert_redirected_to admin_work_schedules_path
    assert_match(/empleados asignados/, flash[:alert])
  end

  test "the employee form assigns a schedule" do
    schedule = create_schedule(name: "Oficina")
    employee = create_employee
    get edit_admin_employee_path(employee)
    assert_select "#employee_work_schedule_id option[data-summary]", text: "Oficina"
    assert_select "#employee_work_schedule_id option[value='']", text: "Sin horario"

    patch admin_employee_path(employee), params: { employee: { work_schedule_id: schedule.id } }
    assert_equal schedule, employee.reload.work_schedule
    follow_redirect!
    assert_select "dd a", text: "Oficina"
  end
end
