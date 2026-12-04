module Admin
  class EnrollmentsController < BaseController
    before_action :set_employee, except: :index

    def index
      @pagy, @employees = pagy(Employee.face_pending.includes(:site).order(:updated_at))
    end

    def show
      @templates = @employee.face_templates.pending.order(:pose)
      @templates = @employee.face_templates.order(:pose) if @templates.empty?
    end

    def approve
      templates = @employee.face_templates.pending
      if templates.empty?
        return redirect_to admin_enrollment_path(@employee), alert: "No hay fotos pendientes para aprobar."
      end

      Employee.transaction do
        templates.update_all(status: "approved", reviewed_by_id: current_admin.id, reviewed_at: Time.current, updated_at: Time.current)
        @employee.update!(face_status: "approved")
      end
      redirect_to admin_enrollments_path, notice: "Enrolamiento de #{@employee.full_name} aprobado."
    end

    def reject
      Employee.transaction do
        @employee.face_templates.pending
                 .update_all(status: "rejected", reviewed_by_id: current_admin.id, reviewed_at: Time.current, updated_at: Time.current)
        @employee.update!(face_status: "rejected")
      end
      redirect_to admin_enrollments_path, notice: "Enrolamiento de #{@employee.full_name} rechazado. Deberá tomarse las fotos otra vez."
    end

    private

    def set_employee
      @employee = Employee.find(params[:id])
    end
  end
end
