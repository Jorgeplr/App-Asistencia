require "test_helper"

class AttendanceVerifierTest < ActiveSupport::TestCase
  setup do
    @employee = approve_face!(create_employee)
    @site = @employee.site
  end

  def verify(**attrs)
    record = build_record(@employee, **attrs)
    AttendanceVerifier.new(record).call
    record.reload
  end

  def far_lat
    -2.160998 # ~1.1 km al norte
  end

  test "1. mocked location wins over every other problem" do
    stub = stub_face_ok
    record = verify(mocked_location: true, liveness: { "passed" => false }, latitude: far_lat)
    assert record.rejected?
    assert_equal "mocked_location", record.rejection_reason
    assert_not_requested stub
  end

  test "2. liveness failed" do
    stub = stub_face_ok
    record = verify(liveness: { "passed" => false }, latitude: far_lat)
    assert_equal ["rejected", "liveness_failed"], [record.status, record.rejection_reason]
    assert_not_requested stub
  end

  test "2. missing liveness counts as failed" do
    record = verify(liveness: {})
    assert_equal "liveness_failed", record.rejection_reason
  end

  test "3. outside geofence stores the distance" do
    stub = stub_face_ok
    record = verify(latitude: far_lat)
    assert_equal ["rejected", "outside_geofence"], [record.status, record.rejection_reason]
    assert_not record.within_geofence
    assert_operator record.distance_m, :>, 1000
    assert_not_requested stub
  end

  test "4. no_face and multiple_faces from face-service" do
    stub_face_error("no_face")
    assert_equal "no_face", verify.rejection_reason

    stub_face_error("multiple_faces")
    record = verify
    assert_equal ["rejected", "multiple_faces"], [record.status, record.rejection_reason]
  end

  test "5. spoof detected" do
    stub_face_ok(spoof_score: 0.5)
    record = verify
    assert_equal ["rejected", "spoof_detected"], [record.status, record.rejection_reason]
    assert_in_delta 0.5, record.spoof_score, 1e-9
  end

  test "5. spoof check skipped when spoof_score is nil" do
    stub_face_ok(spoof_score: nil)
    record = verify
    assert record.verified?
    assert_nil record.spoof_score
  end

  test "6. face mismatch" do
    stub_face_ok(embedding: unit_vector(5))
    record = verify
    assert_equal ["rejected", "face_mismatch"], [record.status, record.rejection_reason]
    assert_in_delta 0.0, record.match_score, 1e-6
  end

  test "7. clock drift flags online records" do
    stub_face_ok
    record = verify(captured_at: 10.minutes.ago, received_at: Time.current)
    assert_equal ["flagged", "clock_drift"], [record.status, record.rejection_reason]
  end

  test "7. old offline records are flagged, recent ones are not" do
    stub_face_ok
    record = verify(offline: true, captured_at: 13.hours.ago, received_at: Time.current)
    assert_equal ["flagged", "offline_too_old"], [record.status, record.rejection_reason]

    assert verify(offline: true, captured_at: 2.hours.ago, received_at: Time.current).verified?
  end

  test "7. low accuracy flags" do
    stub_face_ok
    record = verify(accuracy_m: 120)
    assert_equal ["flagged", "accuracy_low"], [record.status, record.rejection_reason]
  end

  test "8. verified with scores and geofence" do
    stub_face_ok(spoof_score: 0.05)
    record = verify
    assert record.verified?
    assert_nil record.rejection_reason
    assert record.within_geofence
    assert_in_delta 1.0, record.match_score, 1e-6
    assert_in_delta 0.05, record.spoof_score, 1e-9
  end

  test "face-service unavailable leaves the record pending and re-raises" do
    stub_request(:post, FACE_URL).to_timeout
    record = build_record(@employee)
    assert_raises(FaceServiceClient::Unavailable) { AttendanceVerifier.new(record).call }
    record.reload
    assert record.pending?
    assert record.within_geofence
  end
end
