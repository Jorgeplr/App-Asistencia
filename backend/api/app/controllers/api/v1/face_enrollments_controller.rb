module Api
  module V1
    class FaceEnrollmentsController < BaseController
      before_action :authenticate_employee!

      def create
        if current_employee.face_approved?
          return render_error(:conflict, "already_enrolled", "Tu rostro ya está registrado. RRHH debe restablecerlo para volver a enrolar.")
        end
        unless current_employee.consented?
          return render_error(:conflict, "consent_required", "Debes aceptar el consentimiento de datos biométricos antes de registrar tu rostro.")
        end

        files = FaceTemplate::POSES.index_with { |pose| params[pose] }
        missing = files.reject { |_pose, file| uploaded_file?(file) }.transform_values { "missing" }
        return render_validation_failed(missing) if missing.any?

        results = {}
        failures = {}
        client = FaceServiceClient.new
        files.each do |pose, file|
          result = client.analyze(file.tempfile, filename: file.original_filename, content_type: file.content_type)
          failure = enrollment_failure(result)
          failure ? failures[pose] = failure : results[pose] = result
        rescue FaceServiceClient::FaceError => e
          failures[pose] = e.code
        end

        if failures.any?
          return render_error(:unprocessable_entity, "enrollment_failed",
                              "No pudimos validar algunas fotos. Vuelve a tomarlas.", details: failures)
        end

        save_templates!(files, results)
        render json: EmployeePresenter.new(current_employee.reload), status: :created
      rescue FaceServiceClient::Unavailable
        render_error :service_unavailable, "face_service_unavailable",
                     "El servicio de reconocimiento facial no está disponible. Intenta en unos minutos."
      end

      private

      def enrollment_failure(result)
        if !result.spoof_score.nil? && result.spoof_score >= AttendanceVerifier.spoof_threshold
          "spoof_detected"
        elsif !result.quality_ok?
          result.quality_issues.first.presence || "low_quality"
        end
      end

      def save_templates!(files, results)
        Employee.transaction do
          current_employee.face_templates.where(status: %w[pending rejected]).destroy_all
          results.each do |pose, result|
            template = current_employee.face_templates.new(
              pose: pose, status: "pending", embedding: result.embedding,
              det_score: result.det_score, spoof_score: result.spoof_score, quality: result.quality
            )
            file = files.fetch(pose)
            file.tempfile.rewind
            template.photo.attach(io: file.tempfile, filename: "#{pose}#{File.extname(file.original_filename.to_s).presence || '.jpg'}",
                                  content_type: file.content_type.presence || "image/jpeg")
            template.save!
          end
          current_employee.update!(face_status: "pending")
        end
      end
    end
  end
end
