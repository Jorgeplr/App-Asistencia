require "test_helper"

class Api::V1::PasswordTest < ActionDispatch::IntegrationTest
  setup do
    @employee = create_employee(code: "EMP001", email: "ana@empresa.com")
    @tokens = login!(@employee)
  end

  def change!(current:, password:, headers: auth_headers(@tokens))
    patch "/api/v1/me/password", params: { current_password: current, password: password }, headers: headers, as: :json
  end

  test "changes the password, revokes old refresh tokens and returns a fresh session" do
    change!(current: TestFactories::PASSWORD, password: "NuevaClave2026!")

    assert_response :ok
    assert json["access_token"].present?
    assert json["refresh_token"].present?
    assert_equal "EMP001", json.dig("employee", "code")
    assert @employee.reload.authenticate("NuevaClave2026!")
    new_refresh = json["refresh_token"]

    # El refresh nuevo funciona…
    post "/api/v1/auth/refresh", params: { refresh_token: new_refresh, device_uuid: ApiHelpers::DEVICE }, as: :json
    assert_response :ok
    # …y el anterior quedó revocado.
    post "/api/v1/auth/refresh", params: { refresh_token: @tokens["refresh_token"], device_uuid: ApiHelpers::DEVICE }, as: :json
    assert_response :unauthorized
  end

  test "wrong current password is rejected without changing anything" do
    change!(current: "incorrecta", password: "NuevaClave2026!")

    assert_response :unprocessable_entity
    assert_equal "invalid_current_password", json["error"]
    assert @employee.reload.authenticate(TestFactories::PASSWORD)
  end

  test "new password must be at least 8 characters and different from the current one" do
    change!(current: TestFactories::PASSWORD, password: "corta")
    assert_response :unprocessable_entity
    assert_equal "validation_failed", json["error"]
    assert_equal "too_short", json.dig("details", "password")

    change!(current: TestFactories::PASSWORD, password: TestFactories::PASSWORD)
    assert_response :unprocessable_entity
    assert_equal "same_as_current", json.dig("details", "password")
  end

  test "requires authentication" do
    change!(current: TestFactories::PASSWORD, password: "NuevaClave2026!", headers: {})
    assert_response :unauthorized
  end

end
