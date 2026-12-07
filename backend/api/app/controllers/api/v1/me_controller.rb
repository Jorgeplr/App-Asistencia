module Api
  module V1
    class MeController < BaseController
      before_action :authenticate_employee!

      MIN_PASSWORD_LENGTH = 8

      def show
        render json: EmployeePresenter.new(current_employee)
      end

      # PATCH /api/v1/me/password { current_password, password }
      # Cambia la contraseña, cierra todas las sesiones (como el reset de RRHH) y devuelve
      # un par de tokens nuevo para este dispositivo, para no expulsar al usuario actual.
      def update_password
        current = params[:current_password].to_s
        password = params[:password].to_s

        unless current_employee.authenticate(current)
          return render_error(:unprocessable_entity, "invalid_current_password", "La contraseña actual no es correcta.")
        end
        return render_validation_failed(password: "too_short") if password.length < MIN_PASSWORD_LENGTH
        return render_validation_failed(password: "same_as_current") if password == current

        Employee.transaction do
          current_employee.update!(password: password)
          current_employee.refresh_tokens.where(revoked_at: nil).update_all(revoked_at: Time.current)
        end
        render json: TokenIssuer.issue(current_employee, current_device)
      end
    end
  end
end
