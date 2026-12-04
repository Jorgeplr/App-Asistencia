require "test_helper"

class Api::V1::FaceEnrollmentTest < ActionDispatch::IntegrationTest
  setup do
    @employee = create_employee
    @tokens = login!(@employee)
  end

  def enroll
    post "/api/v1/face/enrollment",
         params: { front: jpeg_upload("front.jpg"), left: jpeg_upload("left.jpg"), right: jpeg_upload("right.jpg") },
         headers: auth_headers(@tokens)
  end

  def accept_consent
    post "/api/v1/consent", params: { accepted: true, version: "2026-12" }, headers: auth_headers(@tokens), as: :json
  end

  test "consent stores timestamp and version" do
    accept_consent
    assert_response :ok
    assert json["consent_at"].end_with?("-05:00")
    assert_equal "2026-12", @employee.reload.consent_version
  end

  test "consent must be accepted" do
    post "/api/v1/consent", params: { accepted: false, version: "2026-12" }, headers: auth_headers(@tokens), as: :json
    assert_response :unprocessable_entity
    assert_equal "validation_failed", json["error"]
  end

  test "enrollment requires consent" do
    enroll
    assert_response :conflict
    assert_equal "consent_required", json["error"]
  end

  test "enrollment fails with per-pose details" do
    accept_consent
    ok = { status: 200, body: face_body.to_json, headers: { "Content-Type" => "application/json" } }
    stub_request(:post, FACE_URL).to_return(
      ok,
      { status: 422, body: { error: "no_face", message: "x" }.to_json, headers: { "Content-Type" => "application/json" } },
      ok
    )

    enroll
    assert_response :unprocessable_entity
    assert_equal "enrollment_failed", json["error"]
    assert_equal({ "left" => "no_face" }, json["details"])
    assert_equal 0, @employee.face_templates.count
  end

  test "low quality photos fail enrollment" do
    accept_consent
    stub_face_ok(quality: { ok: false, issues: ["blurry"] })
    enroll
    assert_response :unprocessable_entity
    assert_equal "blurry", json.dig("details", "front")
  end

  test "successful enrollment creates three pending templates" do
    accept_consent
    @employee.face_templates.create!(pose: "front", status: "rejected", embedding: unit_vector(3))
    stub_face_ok

    enroll
    assert_response :created
    assert_equal "pending", json["face_status"]
    templates = @employee.face_templates.order(:pose)
    assert_equal %w[front left right], templates.map(&:pose)
    assert templates.all?(&:pending?)
    assert templates.all? { |t| t.photo.attached? }
    assert_requested :post, FACE_URL, times: 3
  end

  test "approved employees cannot re-enroll" do
    approve_face!(@employee)
    enroll
    assert_response :conflict
    assert_equal "already_enrolled", json["error"]
  end

  test "face-service down → 503" do
    accept_consent
    stub_request(:post, FACE_URL).to_timeout
    enroll
    assert_response :service_unavailable
    assert_equal "face_service_unavailable", json["error"]
  end
end
