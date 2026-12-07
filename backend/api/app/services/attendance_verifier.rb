# Verifica una marcación en el orden exacto del contrato (§2, AttendanceVerifier).
#
# Con huella (verification_method = "fingerprint"), sin llamadas externas:
#   1 mocked_location · 2 biometric_failed · 3 outside_geofence
#   4 flagged (clock_drift, offline_too_old, accuracy_low) · 5 verified
#
# Con rostro (verification_method = "face"):
#   1 mocked_location · 2 liveness_failed · 3 outside_geofence · 4 no_face/multiple_faces
#   5 spoof_detected · 6 face_mismatch · 7 flagged (clock_drift, offline_too_old, accuracy_low) · 8 verified
#
# Si face-service no está disponible levanta FaceServiceClient::Unavailable y deja
# el registro en pending (con la geocerca ya calculada) para que lo reintente el job.
class AttendanceVerifier
  CLOCK_DRIFT_LIMIT = 5.minutes
  LOW_ACCURACY_M = 100

  def self.spoof_threshold
    ENV.fetch("FACE_SPOOF_THRESHOLD", 0.5).to_f
  end

  def self.offline_max_hours
    ENV.fetch("OFFLINE_MAX_HOURS", 12).to_f
  end

  attr_reader :record

  def initialize(record, image: nil, client: FaceServiceClient.new)
    @record = record
    @image = image
    @client = client
  end

  def call
    apply_geofence
    record.fingerprint_verification? ? verify_fingerprint : verify_face
  end

  private

  def verify_fingerprint
    return reject!("mocked_location") if record.mocked_location?
    return reject!("biometric_failed") unless record.biometric_passed?
    return reject!("outside_geofence") unless record.within_geofence

    reason = flag_reason
    finish!(reason ? "flagged" : "verified", reason)
  end

  def verify_face
    return reject!("mocked_location") if record.mocked_location?
    return reject!("liveness_failed") unless record.liveness_passed?
    return reject!("outside_geofence") unless record.within_geofence

    analysis = analyze_photo
    return analysis if analysis.is_a?(AttendanceRecord)

    record.spoof_score = analysis.spoof_score
    if !analysis.spoof_score.nil? && analysis.spoof_score >= self.class.spoof_threshold
      return reject!("spoof_detected")
    end

    matcher = FaceMatcher.new(record.employee)
    record.match_score = matcher.best_score(analysis.embedding)&.round(4)
    return reject!("face_mismatch") unless matcher.match?(record.match_score)

    reason = flag_reason
    finish!(reason ? "flagged" : "verified", reason)
  end

  def apply_geofence
    result = Geofence.check(
      site: record.site,
      latitude: record.latitude,
      longitude: record.longitude,
      accuracy_m: record.accuracy_m
    )
    record.distance_m = result.distance_m
    record.within_geofence = result.within
  end

  def analyze_photo
    @client.analyze(image_io, filename: filename, content_type: content_type)
  rescue FaceServiceClient::FaceError => e
    reject!(e.code)
  rescue FaceServiceClient::Unavailable
    record.save!
    raise
  end

  def flag_reason
    drift = (record.captured_at - record.received_at).abs
    return "clock_drift" if !record.offline? && drift > CLOCK_DRIFT_LIMIT
    return "offline_too_old" if record.offline? && record.captured_at < record.received_at - self.class.offline_max_hours.hours
    return "accuracy_low" if record.accuracy_m.to_f > LOW_ACCURACY_M

    nil
  end

  def reject!(reason)
    finish!("rejected", reason)
  end

  def finish!(status, reason)
    record.status = status
    record.rejection_reason = reason
    record.save!
    record
  end

  def image_io
    @image || StringIO.new(record.photo.download)
  end

  def filename
    record.photo.attached? ? record.photo.filename.to_s : "attendance.jpg"
  end

  def content_type
    record.photo.attached? ? record.photo.content_type : "image/jpeg"
  end
end
