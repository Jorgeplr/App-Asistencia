# Horario con nombre que RRHH asigna a los empleados. Cada día de la semana tiene su entrada,
# salida y almuerzo opcional (WorkScheduleDay); un día sin fila es libre.
class WorkSchedule < ApplicationRecord
  DAY_NAMES = %w[Domingo Lunes Martes Miércoles Jueves Viernes Sábado].freeze
  DAY_SHORT = %w[D L M X J V S].freeze
  # Orden de la semana en pantalla: lunes primero.
  WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0].freeze
  TOLERANCE_RANGE = 0..120

  # autosave: guarda días nuevos/cambiados y borra los marcados; la validación de cada día la hace `days_valid`.
  has_many :days, -> { order(:wday) }, class_name: "WorkScheduleDay", dependent: :delete_all,
                                      inverse_of: :work_schedule, autosave: true, validate: false
  has_many :employees, dependent: :restrict_with_error
  # Un horario que aparece en el historial de alguien no se borra: el reporte de días pasados depende de él.
  has_many :schedule_assignments, dependent: :restrict_with_error

  normalizes :name, with: ->(name) { name.to_s.strip }

  validates :name, presence: true, uniqueness: true, length: { maximum: 80 }
  validates :tolerance_min, numericality: { only_integer: true, in: TOLERANCE_RANGE }
  validate :at_least_one_day, :days_valid

  def day_for(wday)
    days.detect { |day| day.wday == wday }
  end

  # Reemplaza los días con lo que llega del formulario:
  # { "1" => { "enabled" => "1", "start" => "08:00", "end" => "17:00", "lunch_start" => "13:00", "lunch_end" => "14:00" }, ... }
  def assign_days(params)
    params = (params || {}).to_h.transform_keys(&:to_s)
    WEEK_ORDER.each do |wday|
      attrs = (params[wday.to_s] || {}).to_h.transform_keys(&:to_s)
      day = day_for(wday)
      if ActiveModel::Type::Boolean.new.cast(attrs["enabled"])
        day ||= days.build(wday: wday)
        day.assign_attributes(start: attrs["start"], end: attrs["end"],
                              lunch_start: attrs["lunch_start"], lunch_end: attrs["lunch_end"])
      elsif day
        day.mark_for_destruction
      end
    end
  end

  # "L-V 08:00–17:00 · alm. 13:00–14:00; S 08:00–12:00"
  def summary
    active = WEEK_ORDER.filter_map { |wday| day_for(wday) }.reject(&:marked_for_destruction?)
    return "Sin días laborables" if active.empty?

    active.chunk_while { |a, b| a.same_hours?(b) && WEEK_ORDER.index(b.wday) == WEEK_ORDER.index(a.wday) + 1 }
          .map do |group|
            label = group.size == 1 ? DAY_SHORT[group.first.wday] : "#{DAY_SHORT[group.first.wday]}-#{DAY_SHORT[group.last.wday]}"
            "#{label} #{group.first.label}"
          end.join("; ")
  end

  private

  def active_days
    days.reject(&:marked_for_destruction?)
  end

  def at_least_one_day
    errors.add(:base, "Marca al menos un día laborable.") if active_days.empty?
  end

  def days_valid
    active_days.each do |day|
      next if day.valid?

      day.errors.full_messages.each { |message| errors.add(:base, message.start_with?(day.day_name) ? message : "#{day.day_name}: #{message}") }
    end
  end
end
