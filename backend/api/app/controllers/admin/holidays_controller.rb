module Admin
  # Feriados nacionales (todas las sedes) o locales (una sede): no cuentan como falta en el reporte de horas.
  class HolidaysController < BaseController
    before_action :set_holiday, only: %i[edit update destroy]

    def index
      years = Holiday.distinct.pluck(Arel.sql("EXTRACT(YEAR FROM date)::int"))
      @year = params[:year].to_i.between?(2000, 2100) ? params[:year].to_i : Date.current.year
      @years = (years + [Date.current.year, Date.current.year + 1, @year]).uniq.sort
      @holidays = Holiday.includes(:site).where(date: Date.new(@year, 1, 1)..Date.new(@year, 12, 31)).order(:date, :site_id)
    end

    def new
      @holiday = Holiday.new(date: params[:date].presence)
    end

    def create
      @holiday = Holiday.new(holiday_params)
      if @holiday.save
        redirect_to admin_holidays_path(year: @holiday.date.year), notice: "Feriado agregado."
      else
        render :new, status: :unprocessable_entity
      end
    end

    def edit; end

    def update
      if @holiday.update(holiday_params)
        redirect_to admin_holidays_path(year: @holiday.date.year), notice: "Feriado actualizado."
      else
        render :edit, status: :unprocessable_entity
      end
    end

    def destroy
      @holiday.destroy!
      redirect_to admin_holidays_path(year: @holiday.date.year), notice: "Feriado eliminado."
    end

    private

    def set_holiday
      @holiday = Holiday.find(params[:id])
    end

    def holiday_params
      params.require(:holiday).permit(:date, :name, :site_id)
    end
  end
end
