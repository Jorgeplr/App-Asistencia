require "test_helper"

class Api::V1::AuthTest < ActionDispatch::IntegrationTest
  setup { @employee = create_employee(code: "EMP001", email: "ana@empresa.com") }

  test "login binds the device and returns tokens + employee" do
    body = login!(@employee)

    assert_response :ok
    assert body["access_token"].present?
    assert body["refresh_token"].present?
    assert_equal 900, body["expires_in"]
    assert_equal "EMP001", body.dig("employee", "code")
    assert_equal "none", body.dig("employee", "face_status")
    assert_equal "check_in", body.dig("employee", "next_kind")
    assert_equal "Matriz".class, body.dig("employee", "site", "name").class
    assert_equal ApiHelpers::DEVICE, @employee.active_device.device_uuid
    assert_equal "android", @employee.active_device.platform

    payload = JwtService.decode(body["access_token"])
    assert_equal @employee.id, payload["sub"]
    assert_equal @employee.active_device.id, payload["did"]
  end

  test "login with email works and same device can log in again" do
    login!(@employee, identifier: "ANA@empresa.com")
    assert_response :ok
    login!(@employee)
    assert_response :ok
    assert_equal 1, @employee.devices.count
  end

  test "second device gets 403 device_mismatch" do
    login!(@employee)
    body = login!(@employee, device_uuid: "22222222-2222-4222-8222-222222222222")

    assert_response :forbidden
    assert_equal "device_mismatch", body["error"]
    assert body["message"].present?
  end

  test "after HR resets the device a new phone can be bound" do
    login!(@employee)
    @employee.reset_device!
    login!(@employee, device_uuid: "22222222-2222-4222-8222-222222222222")
    assert_response :ok
  end

  test "bad credentials → 401 invalid_credentials" do
    body = login!(@employee, password: "incorrecta")
    assert_response :unauthorized
    assert_equal "invalid_credentials", body["error"]

    login!(@employee, identifier: "NOEXISTE")
    assert_response :unauthorized
  end

  test "missing fields → 422 validation_failed with details" do
    post "/api/v1/auth/login", params: { identifier: "EMP001" }, as: :json
    assert_response :unprocessable_entity
    assert_equal "validation_failed", json["error"]
    assert_equal "missing", json.dig("details", "password")
    assert_equal "missing", json.dig("details", "device_uuid")
  end

  test "inactive employee → 403 employee_inactive" do
    @employee.update!(active: false)
    body = login!(@employee)
    assert_response :forbidden
    assert_equal "employee_inactive", body["error"]
  end

  test "refresh rotates the token and revokes the previous one" do
    first = login!(@employee)
    post "/api/v1/auth/refresh", params: { refresh_token: first["refresh_token"], device_uuid: ApiHelpers::DEVICE }, as: :json
    assert_response :ok
    second = json
    assert second["access_token"].present?
    assert_not_equal first["refresh_token"], second["refresh_token"]

    # Reusar el anterior falla y revoca el nuevo (posible robo).
    post "/api/v1/auth/refresh", params: { refresh_token: first["refresh_token"], device_uuid: ApiHelpers::DEVICE }, as: :json
    assert_response :unauthorized
    assert_equal "invalid_refresh_token", json["error"]

    post "/api/v1/auth/refresh", params: { refresh_token: second["refresh_token"], device_uuid: ApiHelpers::DEVICE }, as: :json
    assert_response :unauthorized
  end

  test "refresh from another device or after expiry fails" do
    tokens = login!(@employee)
    post "/api/v1/auth/refresh", params: { refresh_token: tokens["refresh_token"], device_uuid: "otro" }, as: :json
    assert_response :unauthorized

    travel 31.days do
      post "/api/v1/auth/refresh", params: { refresh_token: tokens["refresh_token"], device_uuid: ApiHelpers::DEVICE }, as: :json
      assert_response :unauthorized
    end
  end

  test "logout revokes the refresh token" do
    tokens = login!(@employee)
    delete "/api/v1/auth/logout", params: { refresh_token: tokens["refresh_token"] }, as: :json
    assert_response :no_content

    post "/api/v1/auth/refresh", params: { refresh_token: tokens["refresh_token"], device_uuid: ApiHelpers::DEVICE }, as: :json
    assert_response :unauthorized
  end

  test "me returns the employee contract shape" do
    tokens = login!(@employee)
    get "/api/v1/me", headers: auth_headers(tokens)

    assert_response :ok
    assert_equal %w[attendance_method code consent_at email face_status first_name id last_attendance last_name lunch_done_today next_kind schedule site today_off].sort, json.keys.sort
    assert_equal %w[id latitude longitude name polygon radius_m shape timezone].sort, json["site"].keys.sort
    assert_equal "circle", json.dig("site", "shape")
    assert_nil json.dig("site", "polygon")
    assert_kind_of Float, json.dig("site", "latitude")
  end

  test "me sends the polygon of a polygon site" do
    @employee.site.update!(shape: "polygon", polygon: square_polygon)
    get "/api/v1/me", headers: auth_headers(login!(@employee))
    assert_equal "polygon", json.dig("site", "shape")
    assert_equal 4, json.dig("site", "polygon").size
    assert_kind_of Float, json.dig("site", "polygon", 0, 0)
  end

  test "expired access token → 401 token_expired" do
    tokens = login!(@employee)
    travel 16.minutes do
      get "/api/v1/me", headers: auth_headers(tokens)
      assert_response :unauthorized
      assert_equal "token_expired", json["error"]
    end
  end

  test "missing or garbage token → 401 unauthorized" do
    get "/api/v1/me"
    assert_response :unauthorized
    assert_equal "unauthorized", json["error"]

    get "/api/v1/me", headers: { "Authorization" => "Bearer nope", "X-Device-Id" => ApiHelpers::DEVICE }
    assert_response :unauthorized
  end

  test "X-Device-Id different from the token device → 403 device_mismatch" do
    tokens = login!(@employee)
    get "/api/v1/me", headers: auth_headers(tokens, device_uuid: "otro-telefono")
    assert_response :forbidden
    assert_equal "device_mismatch", json["error"]
  end

  test "revoked device invalidates the access token" do
    tokens = login!(@employee)
    @employee.reset_device!
    get "/api/v1/me", headers: auth_headers(tokens)
    assert_response :unauthorized
  end

  test "deactivated employee → 403 employee_inactive" do
    tokens = login!(@employee)
    @employee.update!(active: false)
    get "/api/v1/me", headers: auth_headers(tokens)
    assert_response :forbidden
    assert_equal "employee_inactive", json["error"]
  end

  test "login is rate limited per identifier → 429 rate_limited" do
    10.times { login!(@employee, password: "incorrecta") }
    body = login!(@employee, password: "incorrecta")
    assert_response :too_many_requests
    assert_equal "rate_limited", body["error"]
  end
end
