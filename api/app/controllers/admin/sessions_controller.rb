module Admin
  class SessionsController < ApplicationController
    layout "admin"

    skip_before_action :verify_authenticity_token, only: :destroy

    def new
      redirect_to admin_root_path if current_admin.present?
    end

    def create
      admin = AdminUser.find_by(email: params[:email].to_s.strip.downcase)

      if admin&.authenticate(params[:password].to_s)
        reset_session
        session[:admin_id] = admin.id
        redirect_to admin_root_path
      else
        flash.now[:alert] = "Correo o contraseña incorrectos."
        render :new, status: :unprocessable_entity
      end
    end

    def destroy
      reset_session
      redirect_to new_admin_session_path, notice: "Sesión cerrada."
    end
  end
end
