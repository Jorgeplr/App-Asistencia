require "test_helper"

class Api::V1::AttendanceTest < ActionDispatch::IntegrationTest
  setup do
    @employee = approve_face!(create_employee)
    @tokens = login!(@employee)
  end

  def mark(**overrides)
    params = {
      photo: jpeg_upload, kind: "check_in", client_uuid: SecureRandom.uuid,
      captured_at: Time.current.iso8601, latitude: "-2.170998", longitude: "-79.922359", accuracy_m: "12",
      mocked_location: "false", liveness: { passed: true, steps: %w[blink turn_left], duration_ms: 3400 }.to_json,
      offline: "false"
    }.merge(overrides)
    post "/api/v1/attendance", params: params, headers: auth_headers(@tokens)
  end

  test "online check-in is verified and matches the contract shape" do
    stub_face_ok
    mark
    assert_response :created
    assert_equal %w[captured_at client_uuid distance_m id kind match_score offline punctuality punctuality_min received_at rejection_reason scheduled_at spoof_score status verification_method within_geofence].sort,
                 json.keys.sort
    assert_equal "verified", json["status"]
    assert_equal true, json["within_geofence"]
    assert json["captured_at"].end_with?("-05:00")
    record = AttendanceRecord.find(json["id"])
    assert record.photo.attached?
    assert_equal @employee.active_device, record.device
    assert_equal true, record.liveness["passed"]
  end

  test "same client_uuid is idempotent" do
    stub_face_ok
    uuid = SecureRandom.uuid
    mark(client_uuid: uuid)
    assert_response :created
    first_id = json["id"]

    assert_no_difference "AttendanceRecord.count" do
      mark(client_uuid: uuid)
    end
    assert_response :ok
    assert_equal first_id, json["id"]
  end

  test "outside the geofence is rejected" do
    stub_face_ok
    mark(latitude: "-2.160998")
    assert_response :created
    assert_equal "rejected", json["status"]
    assert_equal "outside_geofence", json["rejection_reason"]
    assert_equal false, json["within_geofence"]
  end

  test "spoof is rejected" do
    stub_face_ok(spoof_score: 0.91)
    mark
    assert_equal "rejected", json["status"]
    assert_equal "spoof_detected", json["rejection_reason"]
  end

  test "offline records are stored pending and verified by a job" do
    stub = stub_face_ok
    assert_enqueued_with(job: VerifyAttendanceJob) do
      mark(offline: "true", captured_at: 2.hours.ago.iso8601)
    end
    assert_response :created
    assert_equal "pending", json["status"]
    assert_equal true, json["offline"]
    assert_not_requested stub

    perform_enqueued_jobs(only: VerifyAttendanceJob)
    assert AttendanceRecord.find(json["id"]).verified?
  end

  test "face-service unavailable → 201 pending and job enqueued" do
    stub_request(:post, FACE_URL).to_timeout
    assert_enqueued_with(job: VerifyAttendanceJob) { mark }
    assert_response :created
    assert_equal "pending", json["status"]
  end

  test "requires an approved face → 409 face_not_enrolled" do
    @employee.reset_face!
    mark
    assert_response :conflict
    assert_equal "face_not_enrolled", json["error"]
  end

  test "invalid payload → 422 validation_failed" do
    mark(photo: nil, kind: "almuerzo", captured_at: "ayer")
    assert_response :unprocessable_entity
    assert_equal "validation_failed", json["error"]
    assert_equal %w[captured_at kind photo], json["details"].keys.sort
  end

  test "index filters by date and orders desc" do
    old = build_record(@employee, captured_at: Time.zone.local(2026, 11, 30, 8), received_at: Time.zone.local(2026, 11, 30, 8))
    a = build_record(@employee, captured_at: Time.zone.local(2026, 12, 1, 8), received_at: Time.zone.local(2026, 12, 1, 8))
    b = build_record(@employee, kind: "check_out", captured_at: Time.zone.local(2026, 12, 1, 17), received_at: Time.zone.local(2026, 12, 1, 17))

    get "/api/v1/attendance", params: { from: "2026-12-01", to: "2026-12-31" }, headers: auth_headers(@tokens)
    assert_response :ok
    assert_equal [b.id, a.id], json["records"].map { |r| r["id"] }
    assert_not_includes json["records"].map { |r| r["id"] }, old.id

    get "/api/v1/attendance", params: { from: "x" }, headers: auth_headers(@tokens)
    assert_response :unprocessable_entity
  end

  test "me includes last_attendance and next_kind" do
    stub_face_ok
    mark
    get "/api/v1/me", headers: auth_headers(@tokens)
    assert_equal "check_out", json["next_kind"]
    assert_equal "verified", json.dig("last_attendance", "status")
  end
end
