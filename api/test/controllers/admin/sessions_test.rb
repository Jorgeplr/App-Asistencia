require "test_helper"

class Admin::SessionsTest < ActionDispatch::IntegrationTest
  setup do
    @admin = AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
  end

  test "login page renders the branded auth layout with accessible fields" do
    get new_admin_session_path
    assert_response :success
    assert_select "title", /Iniciar sesión · Asistencia/
    assert_select "h1#login-title", "Iniciar sesión"
    assert_select "label[for=email]", "Correo electrónico"
    assert_select "label[for=password]", "Contraseña"
    assert_select "input#email[autocomplete=username][required]"
    assert_select "input#password[autocomplete=current-password][required]"
    assert_select "button#toggle-password[aria-controls=password][aria-pressed=false]"
    assert_select "[role=alert]", count: 0
    # No usa el layout oscuro del panel (sin navegación de admin).
    assert_select "header nav", count: 0
  end

  test "wrong credentials re-render with 422, an alert and invalid fields" do
    post admin_session_path, params: { email: "rrhh@empresa.com", password: "mala" }
    assert_response :unprocessable_entity
    assert_select "#login-error[role=alert]", /Correo o contraseña incorrectos/
    assert_select "input#email[aria-invalid=true][value=?]", "rrhh@empresa.com"
    assert_select "input#password[aria-invalid=true]"
  end

  test "successful login redirects to the panel" do
    post admin_session_path, params: { email: "RRHH@empresa.com ", password: "supersecreta" }
    assert_redirected_to admin_root_path
  end

  test "logout shows a success status on the login page" do
    post admin_session_path, params: { email: @admin.email, password: "supersecreta" }
    delete admin_session_path
    follow_redirect!
    assert_select "[role=status]", /Sesión cerrada/
  end

  test "signed-in admin visiting login is sent to the panel" do
    post admin_session_path, params: { email: @admin.email, password: "supersecreta" }
    get new_admin_session_path
    assert_redirected_to admin_root_path
  end
end
