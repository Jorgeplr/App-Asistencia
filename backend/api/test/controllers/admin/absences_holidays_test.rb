require "test_helper"

class Admin::AbsencesHolidaysTest < ActionDispatch::IntegrationTest
  setup do
    @admin = AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    post admin_session_path, params: { email: "rrhh@empresa.com", password: "supersecreta" }
    @employee = create_employee(work_schedule: create_schedule)
  end

  test "registers an absence with a document and serves it only to admins" do
    get new_admin_absence_path(employee_id: @employee.id, date: "2026-12-07")
    assert_response :success
    assert_select "nav a[href=?][aria-current=page]", admin_absences_path
    assert_select "#absence_starts_on[value='2026-12-07']"

    pdf = Rack::Test::UploadedFile.new(StringIO.new("%PDF-1.4 prueba"), "application/pdf", original_filename: "certificado.pdf")
    assert_difference -> { Absence.count }, 1 do
      post admin_absences_path, params: { return_to: "/admin/timesheets?from=2026-12-07", absence: {
        employee_id: @employee.id, kind: "medical", starts_on: "2026-12-07", ends_on: "2026-12-08", reason: "Gripe", document: pdf
      } }
    end
    assert_redirected_to "/admin/timesheets?from=2026-12-07"
    absence = Absence.last
    assert_equal @admin, absence.created_by
    assert absence.document.attached?

    get admin_absences_path
    assert_select "td", text: "07/12/2026 al 08/12/2026 (2 días)"
    get document_admin_absence_path(absence)
    assert_response :success
    assert_equal "private, no-store", response.headers["Cache-Control"]

    delete admin_session_path
    get document_admin_absence_path(absence)
    assert_redirected_to new_admin_session_path
  end

  test "rejects an external return_to and shows validation errors" do
    post admin_absences_path, params: { return_to: "https://evil.example", absence: {
      employee_id: @employee.id, kind: "vacation", starts_on: "2026-12-07", ends_on: "2026-12-07"
    } }
    assert_redirected_to admin_absences_path

    post admin_absences_path, params: { absence: { employee_id: @employee.id, kind: "other", starts_on: "2026-12-10", ends_on: "2026-12-09" } }
    assert_response :unprocessable_entity
    assert_select ".error-summary li", minimum: 2
  end

  test "holidays: create, list by year, edit and delete" do
    get admin_holidays_path
    assert_response :success
    assert_select "nav a[href=?][aria-current=page]", admin_work_schedules_path
    assert_select ".tabs a.active", text: "Feriados"

    post admin_holidays_path, params: { holiday: { date: "2026-12-25", name: "Navidad", site_id: "" } }
    assert_redirected_to admin_holidays_path(year: 2026)
    follow_redirect!
    assert_select "td", text: "Navidad"
    assert_select "td", text: "Viernes"

    post admin_holidays_path, params: { holiday: { date: "2026-12-25", name: "Otra", site_id: "" } }
    assert_response :unprocessable_entity

    holiday = Holiday.find_by!(name: "Navidad")
    patch admin_holiday_path(holiday), params: { holiday: { name: "Navidad 2026", site_id: @employee.site_id } }
    assert_equal [@employee.site_id, "Navidad 2026"], [holiday.reload.site_id, holiday.name]
    delete admin_holiday_path(holiday)
    refute Holiday.exists?(holiday.id)
  end

  test "timesheet shows justified days, holiday and quick actions" do
    Holiday.create!(date: Date.new(2026, 12, 8), name: "Inmaculada")
    Absence.create!(employee: @employee, kind: "vacation", starts_on: Date.new(2026, 12, 9), ends_on: Date.new(2026, 12, 9))
    travel_to gye("2026-12-11 08:00") do
      get admin_timesheets_path(from: "2026-12-07", to: "2026-12-10", employee_id: @employee.id)
    end
    assert_response :success
    assert_select "td .tag.holiday", text: "Feriado"
    assert_select "td .tag.justified", text: "Justificada"
    assert_select "td .tag.absent", text: "Falta", count: 2
    assert_select "a", text: "Justificar", count: 2
    assert_select "a[href*=?]", "/admin/attendance_records/new", count: 2
  end

  test "employee edit asks for the effective date and the profile shows the history" do
    other = create_schedule(name: "Tarde")
    patch admin_employee_path(@employee), params: { employee: { work_schedule_id: other.id, schedule_effective_from: "2026-12-14" } }
    assert_redirected_to admin_employee_path(@employee)
    assert_equal Date.new(2026, 12, 14), @employee.schedule_assignments.to_a.last.effective_from

    get admin_employee_path(@employee)
    assert_select ".history li", text: /Tarde\s+desde el 14\/12\/2026/
    assert_select ".history li", text: /desde el inicio/
    get edit_admin_employee_path(@employee)
    assert_select "[data-schedule-from][hidden] input[type=date][name='employee[schedule_effective_from]']"
  end
end
