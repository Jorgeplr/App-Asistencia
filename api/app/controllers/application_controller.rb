class ApplicationController < ActionController::Base
  protect_from_forgery with: :exception

  private

  # Vive aquí y no en Admin::BaseController porque el login usa el layout admin
  # cuando todavía no hay sesión.
  def current_admin
    @current_admin ||= AdminUser.find_by(id: session[:admin_id])
  end
  helper_method :current_admin
end
