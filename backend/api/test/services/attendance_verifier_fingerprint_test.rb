require "test_helper"

# Con huella no se llama a face-service: WebMock haría fallar cualquier petición HTTP.
class AttendanceVerifierFingerprintTest < ActiveSupport::TestCase
  setup do
    @employee = create_employee
  end

  def verify(**attrs)
    AttendanceVerifier.new(build_fingerprint_record(@employee, **attrs)).call
  end

  test "biometría superada dentro de la sede queda verificada sin face-service" do
    record = verify
    assert_equal "verified", record.status
    assert_nil record.rejection_reason
    assert_equal true, record.within_geofence
    assert_nil record.match_score
    assert_not_requested :post, TestFactories::FACE_URL
  end

  test "ubicación simulada se rechaza primero" do
    record = verify(mocked_location: true, biometric: { "passed" => false })
    assert_equal "mocked_location", record.rejection_reason
  end

  test "sin biometría superada se rechaza" do
    record = verify(biometric: { "passed" => false, "type" => "fingerprint" })
    assert_equal "rejected", record.status
    assert_equal "biometric_failed", record.rejection_reason
  end

  test "fuera de la geocerca se rechaza" do
    record = verify(latitude: -2.160998)
    assert_equal "outside_geofence", record.rejection_reason
    assert_equal false, record.within_geofence
  end

  test "offline muy antigua queda observada" do
    record = verify(offline: true, captured_at: 13.hours.ago)
    assert_equal "flagged", record.status
    assert_equal "offline_too_old", record.rejection_reason
  end

  test "no exige foto" do
    record = build_fingerprint_record(@employee)
    assert_not record.photo.attached?
    assert record.persisted?
  end
end
