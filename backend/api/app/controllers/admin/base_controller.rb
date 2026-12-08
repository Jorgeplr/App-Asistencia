module Admin
  class BaseController < ApplicationController
    include Pagy::Backend

    layout "admin"

    before_action :require_admin

    private

    # Ruta interna del panel a la que volver tras guardar (p. ej. el reporte de horas); nil si no es segura.
    def return_to_param
      value = params[:return_to].to_s
      value if value.start_with?("/admin") && !value.start_with?("//") && !value.include?("\\") && value.length <= 2000
    end
    helper_method :return_to_param

    def require_admin
      redirect_to new_admin_session_path, alert: "Inicia sesión para continuar." if current_admin.nil?
    end
  end
end
