module Admin
  class EmployeesController < BaseController
    before_action :set_employee, except: %i[index new create]

    def index
      scope = Employee.includes(:site, :devices).order(:last_name, :first_name)
      if params[:q].present?
        term = "%#{Employee.sanitize_sql_like(params[:q].strip)}%"
        scope = scope.where("code ILIKE :t OR first_name ILIKE :t OR last_name ILIKE :t OR email ILIKE :t OR document_id ILIKE :t", t: term)
      end
      scope = scope.where(site_id: params[:site_id]) if params[:site_id].present?
      @pagy, @employees = pagy(scope)
    end

    def show
      @device = @employee.active_device
      @templates = @employee.face_templates.order(:pose)
      @records = @employee.attendance_records.includes(:site).recent_first.limit(20)
    end

    def new
      @employee = Employee.new(active: true, site: Site.order(:name).first)
    end

    def create
      @employee = Employee.new(employee_params)
      if @employee.save
        redirect_to admin_employee_path(@employee), notice: "Empleado creado."
      else
        render :new, status: :unprocessable_entity
      end
    end

    def edit; end

    def update
      attrs = employee_params
      attrs = attrs.except(:password) if attrs[:password].blank?
      if @employee.update(attrs)
        redirect_to admin_employee_path(@employee), notice: "Empleado actualizado."
      else
        render :edit, status: :unprocessable_entity
      end
    end

    def destroy
      @employee.destroy!
      redirect_to admin_employees_path, notice: "Empleado eliminado."
    end

    def reset_password
      password = params[:password].to_s
      if password.length < 8
        redirect_to admin_employee_path(@employee), alert: "La contraseña debe tener al menos 8 caracteres."
      elsif @employee.update(password: password)
        @employee.refresh_tokens.where(revoked_at: nil).update_all(revoked_at: Time.current)
        redirect_to admin_employee_path(@employee), notice: "Contraseña actualizada. Las sesiones móviles se cerraron."
      else
        redirect_to admin_employee_path(@employee), alert: @employee.errors.full_messages.to_sentence
      end
    end

    def reset_device
      @employee.reset_device!
      redirect_to admin_employee_path(@employee), notice: "Dispositivo liberado. El empleado puede iniciar sesión en un teléfono nuevo."
    end

    def reset_face
      @employee.reset_face!
      redirect_to admin_employee_path(@employee), notice: "Rostro restablecido. El empleado debe enrolarse de nuevo."
    end

    private

    def set_employee
      @employee = Employee.find(params[:id])
    end

    def employee_params
      params.require(:employee).permit(:code, :document_id, :first_name, :last_name, :email, :password, :site_id, :work_schedule_id, :schedule_effective_from, :active)
    end
  end
end
