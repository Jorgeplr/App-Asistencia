require "test_helper"

class Api::V1::AttendanceFingerprintTest < ActionDispatch::IntegrationTest
  BIOMETRIC_OK = { passed: true, type: "fingerprint", security_level: "strong" }.freeze

  setup do
    @previous_method = ENV["ATTENDANCE_METHOD"]
    ENV["ATTENDANCE_METHOD"] = "fingerprint"
    # Sin consentimiento facial ni rostro aprobado: con huella no hacen falta.
    @employee = create_employee
    @tokens = login!(@employee)
  end

  teardown { ENV["ATTENDANCE_METHOD"] = @previous_method }

  def mark(**overrides)
    params = {
      kind: "check_in", client_uuid: SecureRandom.uuid, captured_at: Time.current.iso8601,
      latitude: "-2.170998", longitude: "-79.922359", accuracy_m: "12", mocked_location: "false",
      biometric: BIOMETRIC_OK.to_json, offline: "false"
    }.merge(overrides)
    post "/api/v1/attendance", params: params, headers: auth_headers(@tokens)
  end

  test "/me informa el método de marcación" do
    get "/api/v1/me", headers: auth_headers(@tokens)
    assert_response :ok
    assert_equal "fingerprint", json["attendance_method"]
    assert_equal "none", json["face_status"]
  end

  test "marca con huella sin foto y queda verificada al instante" do
    mark
    assert_response :created
    assert_equal "verified", json["status"]
    assert_equal "fingerprint", json["verification_method"]
    record = AttendanceRecord.find(json["id"])
    assert_not record.photo.attached?
    assert_equal({ "passed" => true, "type" => "fingerprint", "security_level" => "strong" }, record.biometric)
    assert_equal({}, record.liveness)
    assert_not_requested :post, TestFactories::FACE_URL
  end

  test "las marcaciones offline también se verifican al instante (sin job)" do
    assert_no_enqueued_jobs only: VerifyAttendanceJob do
      mark(offline: "true", captured_at: 10.minutes.ago.iso8601)
    end
    assert_equal "verified", json["status"]
  end

  test "sin datos de biometría es un error de validación" do
    mark(biometric: nil)
    assert_response :unprocessable_entity
    assert_equal "validation_failed", json["error"]
    assert_equal "missing", json.dig("details", "biometric")
  end

  test "biometría no superada se rechaza" do
    mark(biometric: { passed: false, type: "fingerprint" }.to_json)
    assert_response :created
    assert_equal "rejected", json["status"]
    assert_equal "biometric_failed", json["rejection_reason"]
  end

  test "passed como texto no cuenta como superada y se descartan campos desconocidos" do
    mark(biometric: { passed: "true", type: "otro", extra: "x" }.to_json)
    assert_equal "biometric_failed", json["rejection_reason"]
    assert_equal({ "passed" => false }, AttendanceRecord.find(json["id"]).biometric)
  end

  test "ignora una foto enviada por error" do
    mark(photo: jpeg_upload)
    assert_response :created
    assert_not AttendanceRecord.find(json["id"]).photo.attached?
  end

  test "es idempotente por client_uuid" do
    uuid = SecureRandom.uuid
    mark(client_uuid: uuid)
    assert_no_difference "AttendanceRecord.count" do
      mark(client_uuid: uuid)
    end
    assert_response :ok
  end
end
