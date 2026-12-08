require "test_helper"

class EmployeeTest < ActiveSupport::TestCase
  test "valid with required attributes" do
    assert create_employee.persisted?
  end

  test "requires code, names and a valid email" do
    employee = Employee.new(site: create_site, password: "Empleado123!")
    assert_not employee.valid?
    assert employee.errors.added?(:code, :blank)
    assert employee.errors.added?(:first_name, :blank)
    assert employee.errors.added?(:email, :blank)

    employee.email = "no-es-correo"
    employee.valid?
    assert_includes employee.errors[:email], "no es un correo válido"
  end

  test "code and email are unique after normalization" do
    create_employee(code: "EMP900", email: "dup@empresa.com")
    other = Employee.new(code: " emp900 ", email: "DUP@empresa.com ", first_name: "X", last_name: "Y",
                         password: "Empleado123!", site: create_site)
    assert_not other.valid?
    assert other.errors.of_kind?(:code, :taken)
    assert other.errors.of_kind?(:email, :taken)
  end

  test "error messages are in Spanish" do
    employee = Employee.new
    employee.valid?
    assert_includes employee.errors.full_messages, "Código no puede estar en blanco"
  end

  test "rejects unknown face_status" do
    employee = create_employee
    employee.face_status = "bogus"
    assert_not employee.valid?
  end

  test "finds by code or email" do
    employee = create_employee(code: "EMP777", email: "luis@empresa.com")
    assert_equal employee, Employee.find_by_identifier("emp777")
    assert_equal employee, Employee.find_by_identifier(" LUIS@empresa.com ")
    assert_nil Employee.find_by_identifier("")
  end

  test "next_kind alternates with today's last non-rejected record" do
    employee = create_employee
    assert_equal "check_in", employee.next_kind

    build_record(employee, kind: "check_in", status: "verified")
    assert_equal "check_out", employee.next_kind

    build_record(employee, kind: "check_out", status: "rejected", captured_at: 1.minute.from_now)
    assert_equal "check_out", employee.next_kind
  end

  test "next_kind asks for lunch on days that have it" do
    employee = create_employee(work_schedule: create_schedule)
    travel_to gye("2026-12-07 09:00") do
      build_record(employee, kind: "check_in", status: "verified", captured_at: gye("2026-12-07 08:00"))
      assert_equal "lunch_out", employee.next_kind
    end
    travel_to gye("2026-12-12 09:00") do # sábado sin almuerzo
      build_record(employee, kind: "check_in", status: "verified", captured_at: gye("2026-12-12 08:00"))
      assert_equal "check_out", employee.next_kind
    end
  end

  test "reset_face! removes templates and returns to none" do
    employee = approve_face!(create_employee)
    employee.reset_face!
    assert employee.reload.face_none?
    assert_empty employee.face_templates
  end
end
