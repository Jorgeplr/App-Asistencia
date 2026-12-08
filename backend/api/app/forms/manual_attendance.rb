# Marcación que RRHH registra desde el panel (marca olvidada o falla del teléfono). La fecha y la hora se
# interpretan en la zona de la sede del empleado. Queda verificada, con autor y motivo, y su puntualidad se
# calcula igual que la de la app. Después recalcula las marcas posteriores del mismo día, porque el regreso
# de almuerzo depende de la salida a almuerzo.
class ManualAttendance
  include ActiveModel::Model
  include ActiveModel::Attributes

  attribute :employee_id, :integer
  attribute :kind, :string
  attribute :date, :date
  attribute :time, :string
  attribute :reason, :string

  validates :employee, presence: true
  validates :kind, inclusion: { in: AttendanceRecord::KINDS, message: "no es válido" }
  validates :date, presence: true
  TIME_FORMAT = /\A([01]\d|2[0-3]):[0-5]\d\z/

  validates :time, format: { with: TIME_FORMAT, message: "debe tener el formato HH:MM" }
  validates :reason, presence: true, length: { maximum: 500 }
  validate :not_in_future

  attr_reader :record

  def self.human_attribute_name(attr, options = {})
    { "employee" => "Empleado", "employee_id" => "Empleado", "kind" => "Tipo", "date" => "Fecha",
      "time" => "Hora", "reason" => "Motivo" }.fetch(attr.to_s) { super }
  end

  def self.model_name
    ActiveModel::Name.new(self, nil, "ManualAttendance")
  end

  def employee
    @employee ||= Employee.includes(:site).find_by(id: employee_id) if employee_id
  end

  def captured_at
    return nil unless employee && date && time.to_s.match?(TIME_FORMAT)

    hours, minutes = time.split(":").map(&:to_i)
    employee.site.time_zone.local(date.year, date.month, date.day, hours, minutes)
  end

  def save(admin)
    return false unless valid?

    now = Time.current
    @record = employee.attendance_records.new(
      verification_method: AttendanceRecord::MANUAL, site: employee.site, kind: kind,
      client_uuid: "manual-#{SecureRandom.uuid}", captured_at: captured_at, received_at: now,
      status: "verified", reviewed_by: admin, reviewed_at: now, created_by: admin, manual_reason: reason.strip
    )
    AttendanceRecord.transaction do
      PunctualityEvaluator.new(@record).call
      @record.save!
      self.class.reevaluate_after(@record)
    end
    true
  rescue ActiveRecord::RecordInvalid => e
    e.record.errors.full_messages.each { |message| errors.add(:base, message) }
    false
  end

  # Recalcula la puntualidad de las marcas del mismo día local posteriores a `record` (al crear o borrar una manual).
  def self.reevaluate_after(record)
    tz = record.time_zone
    day_end = record.captured_at.in_time_zone(tz).end_of_day
    record.employee.attendance_records.where(captured_at: record.captured_at..day_end).where.not(id: record.id)
          .order(:captured_at, :id).each do |later|
      PunctualityEvaluator.new(later).call
      later.save! if later.changed?
    end
  end

  private

  def not_in_future
    at = captured_at
    errors.add(:time, "no puede ser posterior a la hora actual") if at && at > 1.minute.from_now
  end
end
