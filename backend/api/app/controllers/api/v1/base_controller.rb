module Api
  module V1
    class BaseController < ActionController::API
      rescue_from ActiveRecord::RecordNotFound do
        render_error :not_found, "not_found", "Recurso no encontrado."
      end

      private

      attr_reader :current_employee, :current_device

      # Bearer JWT + X-Device-Id igual al dispositivo del token + dispositivo no revocado + empleado activo.
      def authenticate_employee!
        token = request.authorization.to_s[/\ABearer\s+(.+)\z/i, 1]
        return render_unauthorized if token.blank?

        payload = JwtService.decode(token)
        employee = Employee.includes(:site).find_by(id: payload["sub"])
        device = employee && employee.devices.find_by(id: payload["did"])
        # Dispositivo revocado por RRHH: el token deja de servir y la app debe volver a iniciar sesión.
        return render_unauthorized if employee.nil? || device.nil? || device.revoked?

        unless ActiveSupport::SecurityUtils.secure_compare(device.device_uuid, request.headers["X-Device-Id"].to_s)
          return render_error(:forbidden, "device_mismatch", "Este dispositivo no está autorizado para tu cuenta. Pide a RRHH que lo restablezca.")
        end
        return render_employee_inactive unless employee.active?

        @current_employee = employee
        @current_device = device
      rescue JwtService::Expired
        render_error :unauthorized, "token_expired", "Tu sesión expiró."
      rescue JwtService::Invalid
        render_unauthorized
      end

      def render_error(status, code, message, details: nil)
        body = { error: code, message: message }
        body[:details] = details if details
        render json: body, status: status
      end

      def render_unauthorized
        render_error :unauthorized, "unauthorized", "Inicia sesión para continuar."
      end

      def render_employee_inactive
        render_error :forbidden, "employee_inactive", "Tu cuenta está desactivada. Contacta a RRHH."
      end

      def render_validation_failed(details)
        render_error :unprocessable_entity, "validation_failed", "Revisa los datos enviados.", details: details
      end

      def boolean_param(value)
        ActiveModel::Type::Boolean.new.cast(value) || false
      end

      def uploaded_file?(value)
        value.respond_to?(:read) && value.respond_to?(:original_filename)
      end
    end
  end
end
