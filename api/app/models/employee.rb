class Employee < ApplicationRecord
  has_secure_password

  belongs_to :site
  has_many :devices, dependent: :destroy
  has_many :refresh_tokens, dependent: :delete_all
  has_many :face_templates, dependent: :destroy
  has_many :attendance_records, dependent: :destroy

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

  # Siguiente marcación sugerida: si la última válida de hoy (zona de la sede) fue
  # entrada, toca salida; en cualquier otro caso, entrada.
  def next_kind
    today = Time.current.in_time_zone(site.time_zone).all_day
    last = attendance_records.where(captured_at: today).where.not(status: "rejected")
                             .order(captured_at: :desc, id: :desc).first
    last&.check_in? ? "check_out" : "check_in"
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
end
