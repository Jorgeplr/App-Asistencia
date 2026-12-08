# Un día laborable de un horario. Horas en minutos desde medianoche, en la zona de la sede del empleado.
# No hay turnos que crucen la medianoche: entrada < salida el mismo día.
class WorkScheduleDay < ApplicationRecord
  belongs_to :work_schedule, inverse_of: :days

  validates :wday, inclusion: { in: 0..6 }, uniqueness: { scope: :work_schedule_id }
  validates :start_min, :end_min, :lunch_start_min, :lunch_end_min,
            numericality: { only_integer: true, in: 0...(24 * 60) }, allow_nil: true
  validate :hours_in_order

  %w[start end lunch_start lunch_end].each do |name|
    define_method(name) { self.class.format_hhmm(public_send("#{name}_min")) }
    define_method("#{name}=") { |value| public_send("#{name}_min=", self.class.parse_hhmm(value)) }
  end

  def self.parse_hhmm(value)
    match = value.to_s.strip.match(/\A(\d{1,2}):(\d{2})\z/)
    return nil unless match

    hours, minutes = match[1].to_i, match[2].to_i
    hours < 24 && minutes < 60 ? hours * 60 + minutes : nil
  end

  def self.format_hhmm(minutes)
    minutes && format("%02d:%02d", minutes / 60, minutes % 60)
  end

  def lunch?
    lunch_start_min.present? && lunch_end_min.present?
  end

  def lunch_minutes
    lunch? ? lunch_end_min - lunch_start_min : 0
  end

  def day_name
    WorkSchedule::DAY_NAMES[wday]
  end

  def label
    base = "#{start}–#{self.end}"
    lunch? ? "#{base} · alm. #{lunch_start}–#{lunch_end}" : base
  end

  def same_hours?(other)
    [start_min, end_min, lunch_start_min, lunch_end_min] ==
      [other.start_min, other.end_min, other.lunch_start_min, other.lunch_end_min]
  end

  def as_api_json
    { start: start, end: self.end, lunch_start: lunch_start, lunch_end: lunch_end }
  end

  # Hora local del día `date` (Date) a `minutes` desde medianoche, en la zona `tz`.
  def self.at(date, minutes, tz)
    tz.local(date.year, date.month, date.day) + minutes.minutes
  end

  private

  def hours_in_order
    return errors.add(:base, "#{day_name}: completa la hora de entrada y de salida.") if start_min.nil? || end_min.nil?

    errors.add(:base, "#{day_name}: la salida debe ser después de la entrada.") if end_min <= start_min
    if lunch_start_min.nil? ^ lunch_end_min.nil?
      errors.add(:base, "#{day_name}: completa el inicio y el fin del almuerzo, o deja ambos vacíos.")
    elsif lunch? && !(start_min < lunch_start_min && lunch_start_min < lunch_end_min && lunch_end_min < end_min)
      errors.add(:base, "#{day_name}: el almuerzo debe estar dentro de la jornada y terminar después de empezar.")
    end
  end
end
