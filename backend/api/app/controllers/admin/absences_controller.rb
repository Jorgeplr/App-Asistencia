module Admin
  # Ausencias justificadas (vacaciones, permisos). El reporte de horas las muestra como "Justificada".
  class AbsencesController < BaseController
    before_action :set_absence, only: %i[edit update destroy document]

    def index
      @filters = params.permit(:employee_id, :kind, :from, :to).to_h.symbolize_keys
      scope = Absence.includes(:employee, :created_by, document_attachment: :blob).recent_first
      scope = scope.where(employee_id: @filters[:employee_id]) if @filters[:employee_id].present?
      scope = scope.where(kind: @filters[:kind]) if Absence::KINDS.include?(@filters[:kind])
      from = safe_date(@filters[:from])
      to = safe_date(@filters[:to])
      scope = scope.where(ends_on: from..) if from
      scope = scope.where(starts_on: ..to) if to
      @pagy, @absences = pagy(scope)
    end

    def new
      today = Date.current
      date = safe_date(params[:date]) || today
      @absence = Absence.new(employee_id: params[:employee_id], kind: "vacation", starts_on: date, ends_on: date)
    end

    def create
      @absence = Absence.new(absence_params.merge(created_by: current_admin))
      if @absence.save
        redirect_to return_to_param || admin_absences_path, notice: "Ausencia registrada."
      else
        render :new, status: :unprocessable_entity
      end
    end

    def edit; end

    def update
      remove_document = params.dig(:absence, :remove_document) == "1" && params.dig(:absence, :document).blank?
      @absence.assign_attributes(absence_params)
      if @absence.save
        @absence.document.purge_later if remove_document
        redirect_to return_to_param || admin_absences_path, notice: "Ausencia actualizada."
      else
        render :edit, status: :unprocessable_entity
      end
    end

    def destroy
      @absence.destroy!
      redirect_to return_to_param || admin_absences_path, notice: "Ausencia eliminada."
    end

    # El documento solo sale por aquí: requiere sesión de admin.
    def document
      attachment = @absence.document
      return head(:not_found) unless attachment.attached?

      response.headers["Cache-Control"] = "private, no-store"
      send_data attachment.download, type: attachment.content_type, disposition: "inline",
                                     filename: attachment.filename.to_s
    end

    private

    def set_absence
      @absence = Absence.find(params[:id])
    end

    def absence_params
      attrs = params.require(:absence).permit(:employee_id, :kind, :starts_on, :ends_on, :reason, :document)
      attrs.delete(:document) if attrs[:document].blank?
      attrs
    end

    def safe_date(value)
      Date.iso8601(value.to_s) if value.present?
    rescue ArgumentError
      nil
    end
  end
end
