class Employee < ApplicationRecord
  has_secure_password

  belongs_to :site
  belongs_to :work_schedule, optional: true
  has_many :devices, dependent: :destroy
  has_many :refresh_tokens, dependent: :delete_all
  has_many :face_templates, dependent: :destroy
  has_many :attendance_records, dependent: :destroy
  has_many :absences, dependent: :destroy
  # Historial de horarios, del más antiguo al más reciente ("desde siempre" primero).
  has_many :schedule_assignments, -> { order(Arel.sql("effective_from ASC NULLS FIRST"), :id) },
           dependent: :delete_all, inverse_of: :employee

  # "none" choca con ActiveRecord::Relation#none, por eso el prefijo (face_none?, Employee.face_pending).
  enum :face_status, { none: "none", pending: "pending", approved: "approved", rejected: "rejected" },
       prefix: :face, validate: true

  normalizes :code, with: ->(code) { code.to_s.strip.upcase }
  normalizes :email, with: ->(email) { email.to_s.strip.downcase }
  normalizes :document_id, with: ->(doc) { doc.to_s.strip.presence }

  validates :code, presence: true, uniqueness: true, length: { maximum: 32 }
  validates :first_name, :last_name, presence: true
  validates :email, presence: true, uniqueness: true,
                    format: { with: URI::MailTo::EMAIL_REGEXP, message: "no es un correo válido" }
  validates :password, length: { minimum: 8 }, allow_nil: true
  validate :schedule_effective_from_valid, if: :will_save_change_to_work_schedule_id?

  after_save :record_schedule_assignment, if: :saved_change_to_work_schedule_id?

  # "Vigente desde" del formulario al cambiar el horario: fecha ISO; "" = reemplaza todo el historial;
  # nil (no enviado) = hoy, o desde siempre si es su primer horario.
  attr_accessor :schedule_effective_from

  scope :active, -> { where(active: true) }

  def self.find_by_identifier(identifier)
    value = identifier.to_s.strip
    return nil if value.empty?

    value.include?("@") ? find_by(email: value.downcase) : find_by(code: value.upcase)
  end

  def full_name
    "#{first_name} #{last_name}"
  end

  def active_device
    devices.active.first
  end

  def consented?
    consent_at.present?
  end

  def last_attendance
    attendance_records.order(captured_at: :desc, id: :desc).first
  end

  # Horario vigente en la fecha según su historial (nil = sin horario ese día).
  def work_schedule_on(date)
    assignments = schedule_assignments.to_a
    return work_schedule if assignments.empty?

    assignments.reverse.detect { |a| a.applies_on?(date) }&.work_schedule
  end

  # Asignación futura ya programada (cambio de horario con fecha posterior a hoy), si la hay.
  def upcoming_schedule_assignment
    schedule_assignments.to_a.detect { |a| a.effective_from && a.effective_from > today }
  end

  def holiday_on(date)
    Holiday.on(date, site_id)
  end

  def absence_on(date)
    absences.overlapping(date, date).first
  end

  # Día del horario que toca en la fecha (zona de la sede); nil si no tiene horario, es día libre o feriado.
  def schedule_day_on(date = today)
    schedule = work_schedule_on(date)
    return nil if schedule.nil? || holiday_on(date)

    schedule.day_for(date.wday)
  end

  def today
    Time.current.in_time_zone(site&.time_zone || Time.zone).to_date
  end

  # Marcas válidas (no rechazadas) del día local `date`, de la más antigua a la más reciente.
  def attendance_on(date)
    tz = site.time_zone
    range = tz.local(date.year, date.month, date.day).all_day
    attendance_records.where(captured_at: range).where.not(status: "rejected").order(:captured_at, :id)
  end

  def lunch_done_today?
    attendance_on(today).exists?(kind: "lunch_out")
  end

  # Siguiente marcación sugerida según la última válida de hoy y el almuerzo del horario (AttendanceSequence).
  def next_kind
    last = attendance_on(today).last
    AttendanceSequence.next_kind(last&.kind, lunch_pending: !!schedule_day_on(today)&.lunch? && !lunch_done_today?)
  end

  # Revoca el dispositivo activo y sus refresh tokens (RRHH lo usa cuando el empleado cambia de teléfono).
  def reset_device!
    transaction do
      now = Time.current
      refresh_tokens.where(revoked_at: nil).update_all(revoked_at: now)
      devices.active.update_all(revoked_at: now)
    end
  end

  def reset_face!
    transaction do
      face_templates.destroy_all
      update!(face_status: "none")
    end
  end

  private

  def schedule_effective_from_date
    value = schedule_effective_from
    return (schedule_assignments.exists? ? today : nil) if value.nil?
    return nil if value.to_s.strip.empty?

    value.is_a?(Date) ? value : Date.iso8601(value.to_s)
  end

  def schedule_effective_from_valid
    date = schedule_effective_from_date
    errors.add(:schedule_effective_from, "no puede ser más de un año en el futuro") if date && date > today + 1.year
  rescue ArgumentError
    errors.add(:schedule_effective_from, "no es una fecha válida")
  end

  # Guarda el cambio en el historial. Las filas con la misma fecha o posteriores se reemplazan;
  # sin fecha, el nuevo horario reemplaza todo el historial (rige desde siempre).
  def record_schedule_assignment
    from = schedule_effective_from_date
    replaced = from ? schedule_assignments.where(effective_from: from..) : schedule_assignments
    replaced.delete_all
    schedule_assignments.create!(work_schedule_id: work_schedule_id, effective_from: from)
    schedule_assignments.reset
    self.schedule_effective_from = nil
  end
end
