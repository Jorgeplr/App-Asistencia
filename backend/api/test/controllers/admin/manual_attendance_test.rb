require "test_helper"

class Admin::ManualAttendanceTest < ActionDispatch::IntegrationTest
  setup do
    @admin = AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    post admin_session_path, params: { email: "rrhh@empresa.com", password: "supersecreta" }
    @employee = create_employee(work_schedule: create_schedule)
  end

  def params(**attrs)
    { manual_attendance: { employee_id: @employee.id, kind: "check_out", date: "2026-12-07", time: "17:00",
                           reason: "Olvidó marcar la salida" }.merge(attrs) }
  end

  test "registers a manual mark, shows its author and allows deleting it" do
    get new_admin_attendance_record_path(employee_id: @employee.id, kind: "check_out", date: "2026-12-07")
    assert_response :success
    assert_select "select[name='manual_attendance[kind]'] option[selected][value=check_out]"

    assert_difference -> { AttendanceRecord.count }, 1 do
      post admin_attendance_records_path, params: params
    end
    record = AttendanceRecord.last
    assert_redirected_to admin_attendance_record_path(record)
    follow_redirect!
    assert_select "h3", text: "Registrada manualmente por RRHH"
    assert_select "p", text: /Olvidó marcar la salida/

    get admin_attendance_records_path(method: "manual")
    assert_select "td", text: /Manual · rrhh@empresa.com/

    delete admin_attendance_record_path(record)
    assert_redirected_to admin_employee_path(@employee)
    refute AttendanceRecord.exists?(record.id)
  end

  test "invalid manual marks re-render the form; app marks cannot be deleted" do
    post admin_attendance_records_path, params: params(reason: "")
    assert_response :unprocessable_entity
    assert_select ".error-summary li", text: /Motivo/

    app_record = build_record(@employee, status: "verified")
    delete admin_attendance_record_path(app_record)
    assert_redirected_to admin_attendance_record_path(app_record)
    assert AttendanceRecord.exists?(app_record.id)
  end
end
