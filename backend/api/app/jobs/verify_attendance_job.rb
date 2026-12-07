# Verifica marcaciones que llegaron desde la cola offline o cuando face-service no
# respondió en línea. Reintenta con backoff polinomial (~4 h en total); si se agotan
# los intentos el registro queda en pending para revisión manual en el panel.
class VerifyAttendanceJob < ApplicationJob
  queue_as :default

  retry_on FaceServiceClient::Unavailable, wait: :polynomially_longer, attempts: 10 do |job, error|
    Rails.logger.error("[VerifyAttendanceJob] sin face-service para la marcación #{job.arguments.first}: #{error.message}")
  end
  discard_on ActiveRecord::RecordNotFound

  def perform(record_id)
    record = AttendanceRecord.find(record_id)
    return unless record.pending?

    AttendanceVerifier.new(record).call
  end
end
