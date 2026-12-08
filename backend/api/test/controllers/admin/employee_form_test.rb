require "test_helper"

class Admin::EmployeeFormTest < ActionDispatch::IntegrationTest
  setup do
    AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    @employee = create_employee(code: "EMP001", first_name: "Ana", last_name: "Pérez")
    create_employee(code: "EMP007", site: @employee.site)
    post admin_session_path, params: { email: "rrhh@empresa.com", password: "supersecreta" }
  end

  test "new form is split in three sections with a live preview" do
    get new_admin_employee_path
    assert_response :success
    assert_select "nav.crumbs a[href=?]", admin_employees_path
    assert_select "fieldset.form-section legend", text: /Datos personales/
    assert_select "fieldset.form-section legend", text: /Acceso a la app/
    assert_select "fieldset.form-section legend", text: /Asignación/
    assert_select "aside.preview-card[aria-live=polite]"
    # Obligatorios marcados y con required; la cédula es opcional.
    %w[first_name last_name code email password site_id].each do |field|
      assert_select "##{"employee_#{field}"}[required]", 1, "#{field} debería ser obligatorio"
    end
    assert_select "#employee_document_id[required]", 0
    assert_select "label[for=employee_first_name] abbr.req"
    assert_select "button[type=submit]", text: /Crear empleado/
  end

  test "suggests the next free EMP code" do
    get new_admin_employee_path
    assert_select "#employee_code[placeholder=EMP008]"
    assert_select "button[data-fill-code=EMP008]"
  end

  test "password has show/hide toggle, generator and meter" do
    get new_admin_employee_path
    assert_select "#employee_password[autocomplete=new-password][minlength='8']"
    assert_select "button[data-password-toggle][aria-controls=employee_password][aria-pressed=false]"
    assert_select "button[data-password-generate]"
    assert_select "[data-password-meter]"
  end

  test "the site select shows each site's geofence" do
    get new_admin_employee_path
    assert_select "#employee_site_id option[data-geofence=?]", "Círculo de 150 m"
    assert_select "[data-site-geofence]", text: "Geocerca: Círculo de 150 m"
  end

  test "active is a switch" do
    get new_admin_employee_path
    assert_select "label.switch input[type=checkbox][role=switch]#employee_active[checked]"
  end

  test "errors appear in a summary and next to each field" do
    post admin_employees_path, params: { employee: {
      code: "EMP001", first_name: "", last_name: "Mendoza", email: "no-es-correo",
      password: "corta", site_id: @employee.site_id, active: "1"
    } }
    assert_response :unprocessable_entity
    assert_select ".error-summary[role=alert] a[href='#employee_first_name']"
    assert_select "#employee_first_name[aria-invalid=true][aria-describedby=employee_first_name_error]"
    assert_select "#employee_first_name_error.field-error"
    assert_select "#employee_code_error", text: /ya está en uso/
    assert_select "#employee_email_error", text: /no es un correo válido/
    assert_select "#employee_password_error"
    # La contraseña nunca se devuelve al navegador.
    assert_select "#employee_password[value]", 0
    # Lo que sí escribió se conserva.
    assert_select "#employee_last_name[value=Mendoza]"
  end

  test "edit form makes the password optional and keeps the code hint" do
    get edit_admin_employee_path(@employee)
    assert_response :success
    assert_select "h1", text: "Editar Ana Pérez"
    assert_select "#employee_password[required]", 0
    assert_select "label[for=employee_password]", text: /Nueva contraseña/
    assert_select "#employee_code_hint", text: /código nuevo/
    assert_select "button[type=submit]", text: /Guardar cambios/
    assert_select "[data-out=initials]", text: "AP"
  end

  test "creating from the redesigned form still works" do
    post admin_employees_path, params: { employee: {
      code: "emp008", document_id: "0911111111", first_name: "Luis", last_name: "Mendoza",
      email: "luis@empresa.com", password: "Empleado123!", site_id: @employee.site_id, active: "1"
    } }
    created = Employee.find_by!(code: "EMP008")
    assert_redirected_to admin_employee_path(created)
    assert created.active?
  end
end
