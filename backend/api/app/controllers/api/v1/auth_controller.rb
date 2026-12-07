module Api
  module V1
    class AuthController < BaseController
      PLATFORMS = %w[android ios].freeze

      def login
        details = {}
        details[:identifier] = "missing" if params[:identifier].blank?
        details[:password] = "missing" if params[:password].blank?
        details[:device_uuid] = "missing" if params[:device_uuid].blank?
        return render_validation_failed(details) if details.any?

        employee = Employee.find_by_identifier(params[:identifier])
        unless employee&.authenticate(params[:password].to_s)
          return render_error(:unauthorized, "invalid_credentials", "Usuario o contraseña incorrectos.")
        end
        return render_employee_inactive unless employee.active?

        device = bind_device(employee)
        if device.nil?
          return render_error(:forbidden, "device_mismatch",
                              "Tu cuenta está vinculada a otro teléfono. Pide a RRHH que restablezca el dispositivo.")
        end

        render json: TokenIssuer.issue(employee, device)
      end

      def refresh
        render json: TokenIssuer.rotate(params[:refresh_token].to_s, device_uuid: params[:device_uuid].to_s)
      rescue TokenIssuer::InvalidRefreshToken
        render_error :unauthorized, "invalid_refresh_token", "Tu sesión ya no es válida. Inicia sesión de nuevo."
      rescue TokenIssuer::EmployeeInactive
        render_employee_inactive
      end

      def logout
        RefreshToken.find_by_raw(params[:refresh_token].to_s)&.revoke!
        head :no_content
      end

      private

      # Sin dispositivo activo → vincula este. Mismo UUID → actualiza datos. Otro activo → nil.
      def bind_device(employee)
        uuid = params[:device_uuid].to_s.strip
        attrs = {
          platform: PLATFORMS.include?(params[:platform].to_s.downcase) ? params[:platform].to_s.downcase : nil,
          model: params[:model].to_s.strip.first(100).presence
        }
        current = employee.active_device

        if current.nil?
          employee.devices.create!(attrs.merge(device_uuid: uuid, bound_at: Time.current))
        elsif current.device_uuid == uuid
          current.update!(attrs.compact)
          current
        end
      rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid
        # Dos logins simultáneos: el índice parcial deja ganar a uno solo.
        winner = employee.devices.active.first
        winner if winner&.device_uuid == uuid
      end
    end
  end
end
