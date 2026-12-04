module Admin
  class EnrollmentsController < BaseController
    before_action :set_employee, except: :index

    def index
      @pagy, @employees = pagy(Employee.face_pending.includes(:site, face_templates: { photo_attachment: :blob }).order(:updated_at))
    end

    def show
      @templates = @employee.face_templates.pending.order(:pose)
      @templates = @employee.face_templates.order(:pose) if @templates.empty?
    end

    def approve
      templates = @employee.face_templates.pending
      if templates.empty?
        return redirect_after_review(alert: "No hay fotos pendientes para aprobar.")
      end

      Employee.transaction do
        templates.update_all(status: "approved", reviewed_by_id: current_admin.id, reviewed_at: Time.current, updated_at: Time.current)
        @employee.update!(face_status: "approved")
      end
      redirect_after_review(notice: "Rostro de #{@employee.full_name} aprobado. Ya puede marcar asistencia.")
    end

    def reject
      Employee.transaction do
        @employee.face_templates.pending
                 .update_all(status: "rejected", reviewed_by_id: current_admin.id, reviewed_at: Time.current, updated_at: Time.current)
        @employee.update!(face_status: "rejected")
      end
      redirect_after_review(notice: "Fotos de #{@employee.full_name} rechazadas. La app le pedirá tomarlas de nuevo.")
    end

    private

    # Desde la ficha del empleado se vuelve a ella; desde la cola, a la siguiente revisión.
    def redirect_after_review(flash_opts)
      target = params[:from] == "employee" ? admin_employee_path(@employee) : admin_enrollments_path
      redirect_to target, flash_opts
    end

    def set_employee
      @employee = Employee.find(params[:id])
    end
  end
end
