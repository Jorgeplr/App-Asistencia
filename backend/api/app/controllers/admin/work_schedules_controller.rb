module Admin
  class WorkSchedulesController < BaseController
    DAY_FIELDS = %i[enabled start end lunch_start lunch_end].freeze
    # Horario sugerido al crear uno nuevo: L-V 08:00–17:00 con almuerzo 13:00–14:00.
    DEFAULT_DAYS = (1..5).to_h do |wday|
      [wday.to_s, { "enabled" => "1", "start" => "08:00", "end" => "17:00", "lunch_start" => "13:00", "lunch_end" => "14:00" }]
    end.freeze

    before_action :set_schedule, only: %i[edit update destroy]

    def index
      @schedules = WorkSchedule.includes(:days).order(:name)
      @staff = Employee.where.not(work_schedule_id: nil).group(:work_schedule_id).count
    end

    def new
      @schedule = WorkSchedule.new(tolerance_min: 5)
      @schedule.assign_days(DEFAULT_DAYS)
    end

    def create
      @schedule = WorkSchedule.new(schedule_params)
      @schedule.assign_days(days_params)
      if @schedule.save
        redirect_to admin_work_schedules_path, notice: "Horario creado. Asígnalo a los empleados desde su ficha."
      else
        render :new, status: :unprocessable_entity
      end
    end

    def edit; end

    def update
      @schedule.assign_attributes(schedule_params)
      @schedule.assign_days(days_params)
      if @schedule.save
        redirect_to admin_work_schedules_path, notice: "Horario actualizado. Aplica desde la próxima marcación; si las horas cambian desde una fecha, mejor crea uno nuevo y asígnalo con «Vigente desde»."
      else
        render :edit, status: :unprocessable_entity
      end
    end

    def destroy
      if @schedule.destroy
        redirect_to admin_work_schedules_path, notice: "Horario eliminado."
      else
        redirect_to admin_work_schedules_path, alert: "No se puede eliminar: tiene empleados asignados o aparece en su historial (el reporte de días pasados lo usa)."
      end
    end

    private

    def set_schedule
      @schedule = WorkSchedule.includes(:days).find(params[:id])
    end

    def schedule_params
      params.require(:work_schedule).permit(:name, :tolerance_min)
    end

    def days_params
      params.require(:work_schedule).fetch(:days, {}).permit((0..6).to_h { |wday| [wday.to_s, DAY_FIELDS] }).to_h
    end
  end
end
