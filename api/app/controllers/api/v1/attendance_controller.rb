module Api
  module V1
    class AttendanceController < BaseController
      MAX_RECORDS = 200

      before_action :authenticate_employee!

      def index
        tz = current_employee.site.time_zone
        from = parse_date(params[:from])
        to = parse_date(params[:to])
        details = {}
        details[:from] = "invalid" if params[:from].present? && from.nil?
        details[:to] = "invalid" if params[:to].present? && to.nil?
        return render_validation_failed(details) if details.any?

        scope = current_employee.attendance_records.includes(:site)
        scope = scope.where(captured_at: tz.local(from.year, from.month, from.day)..) if from
        scope = scope.where(captured_at: ..tz.local(to.year, to.month, to.day).end_of_day) if to
        records = scope.recent_first.limit(MAX_RECORDS)

        render json: { records: records.map { |r| AttendanceRecordPresenter.new(r).as_json } }
      end

      def create
        client_uuid = params[:client_uuid].to_s.strip
        existing = client_uuid.present? && current_employee.attendance_records.find_by(client_uuid: client_uuid)
        return render(json: AttendanceRecordPresenter.new(existing), status: :ok) if existing

        unless current_employee.face_approved?
          return render_error(:conflict, "face_not_enrolled", "Tu rostro aún no está registrado o aprobado por RRHH.")
        end

        captured_at = parse_time(params[:captured_at])
        details = validation_details(client_uuid, captured_at)
        return render_validation_failed(details) if details.any?

        record = build_record(client_uuid, captured_at)
        begin
          record.save!
        rescue ActiveRecord::RecordNotUnique
          return render(json: AttendanceRecordPresenter.new(current_employee.attendance_records.find_by!(client_uuid: client_uuid)), status: :ok)
        end

        verify(record)
        render json: AttendanceRecordPresenter.new(record), status: :created
      end

      private

      def validation_details(client_uuid, captured_at)
        details = {}
        details[:photo] = "missing" unless uploaded_file?(params[:photo])
        details[:kind] = "invalid" unless AttendanceRecord::KINDS.include?(params[:kind].to_s)
        details[:client_uuid] = "missing" if client_uuid.blank?
        details[:client_uuid] = "invalid" if client_uuid.length > 64
        details[:captured_at] = params[:captured_at].blank? ? "missing" : "invalid" if captured_at.nil?
        details
      end

      def build_record(client_uuid, captured_at)
        record = current_employee.attendance_records.new(
          site: current_employee.site,
          device: current_device,
          kind: params[:kind].to_s,
          client_uuid: client_uuid,
          captured_at: captured_at,
          received_at: Time.current,
          latitude: parse_float(params[:latitude]),
          longitude: parse_float(params[:longitude]),
          accuracy_m: parse_float(params[:accuracy_m]),
          mocked_location: boolean_param(params[:mocked_location]),
          liveness: parse_liveness(params[:liveness]),
          offline: boolean_param(params[:offline]),
          status: "pending"
        )
        record.photo.attach(params[:photo])
        record
      end

      def verify(record)
        if record.offline?
          VerifyAttendanceJob.perform_later(record.id)
        else
          begin
            AttendanceVerifier.new(record, image: params[:photo].tempfile).call
          rescue FaceServiceClient::Unavailable => e
            Rails.logger.warn("[attendance] face-service no disponible (#{e.message}); marcación #{record.id} encolada")
            VerifyAttendanceJob.set(wait: 30.seconds).perform_later(record.id)
          end
        end
      end

      def parse_time(value)
        return nil if value.blank?

        Time.iso8601(value.to_s)
      rescue ArgumentError
        nil
      end

      def parse_date(value)
        return nil if value.blank?

        Date.iso8601(value.to_s)
      rescue ArgumentError
        nil
      end

      def parse_float(value)
        return nil if value.blank?

        Float(value.to_s)
      rescue ArgumentError, TypeError
        nil
      end

      def parse_liveness(value)
        data =
          case value
          when ActionController::Parameters then value.to_unsafe_h
          when Hash then value
          when String then (JSON.parse(value) rescue {})
          else {}
          end
        data.is_a?(Hash) ? data.deep_stringify_keys : {}
      end
    end
  end
end
