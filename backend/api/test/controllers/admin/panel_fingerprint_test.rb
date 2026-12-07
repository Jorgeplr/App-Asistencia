require "test_helper"

class Admin::PanelFingerprintTest < ActionDispatch::IntegrationTest
  setup do
    @previous_method = ENV["ATTENDANCE_METHOD"]
    ENV["ATTENDANCE_METHOD"] = "fingerprint"
    @admin = AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    @employee = create_employee(code: "EMP001", first_name: "Ana")
    post admin_session_path, params: { email: @admin.email, password: "supersecreta" }
  end

  teardown { ENV["ATTENDANCE_METHOD"] = @previous_method }

  test "oculta las aprobaciones de rostro" do
    get admin_root_path
    assert_response :ok
    assert_not_includes response.body, "Aprobaciones"
    assert_not_includes response.body, "Rostros por aprobar"

    get admin_employee_path(@employee)
    assert_response :ok
    assert_includes response.body, "Huella del celular vinculado"
    assert_not_includes response.body, "Reiniciar rostro"
    assert_not_includes response.body, "Fotos del rostro"

    get admin_employees_path
    assert_includes response.body, "Sin vincular"
  end

  test "muestra la evidencia de huella en la marcación" do
    record = build_fingerprint_record(@employee, status: "verified")
    get admin_attendance_record_path(record)
    assert_response :ok
    assert_includes response.body, "Huella confirmada en el celular"
    assert_includes response.body, "Huella dactilar"
    assert_not_includes response.body, "Similitud facial"
    assert_not_includes response.body, "Prueba de vida"

    get admin_attendance_records_path
    assert_includes response.body, "Huella confirmada"

    get admin_attendance_records_path(format: :csv)
    assert_response :ok
    assert_includes response.body, "Huella"
  end
end
