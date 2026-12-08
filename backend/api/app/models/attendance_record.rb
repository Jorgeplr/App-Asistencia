class AttendanceRecord < ApplicationRecord
  STATUSES = %w[pending verified rejected flagged].freeze
  KINDS = %w[check_in lunch_out lunch_in check_out].freeze
  PUNCTUALITIES = %w[on_time late early_leave lunch_exceeded unscheduled].freeze
  BIOMETRIC_TYPES = %w[fingerprint face iris].freeze
  # Registrada por RRHH desde el panel (marca olvidada o falla del teléfono).
  MANUAL = "manual".freeze

  belongs_to :employee
  belongs_to :site
  belongs_to :device, optional: true
  belongs_to :reviewed_by, class_name: "AdminUser", optional: true
  belongs_to :created_by, class_name: "AdminUser", optional: true
  has_one_attached :photo

  enum :kind, KINDS.index_with(&:itself), validate: true
  enum :status, STATUSES.index_with(&:itself), validate: true

  validates :client_uuid, presence: true, uniqueness: { scope: :employee_id }, length: { maximum: 64 }
  validates :captured_at, :received_at, presence: true
  validates :punctuality, inclusion: { in: PUNCTUALITIES }, allow_nil: true
  validates :verification_method, inclusion: { in: AttendanceMethod::METHODS + [MANUAL] }
  validates :manual_reason, presence: true, length: { maximum: 500 }, if: :manual?
  validates :created_by, presence: true, on: :create, if: :manual?
  validates :photo, presence: true, on: :create, if: :face_verification?

  scope :recent_first, -> { order(captured_at: :desc, id: :desc) }
  scope :awaiting_review, -> { where(status: %w[flagged rejected], reviewed_at: nil) }

  def time_zone
    site&.time_zone || Time.zone
  end

  def local_captured_at
    captured_at&.in_time_zone(time_zone)
  end

  def face_verification?
    verification_method == "face"
  end

  def manual?
    verification_method == MANUAL
  end

  def fingerprint_verification?
    verification_method == "fingerprint"
  end

  # El celular confirmó la biometría del dueño (huella) en el momento de marcar.
  def biometric_passed?
    biometric.is_a?(Hash) && biometric["passed"] == true
  end

  def liveness_passed?
    liveness.is_a?(Hash) && liveness["passed"] == true
  end

  def google_maps_url
    return nil if latitude.blank? || longitude.blank?

    "https://www.google.com/maps?q=#{latitude},#{longitude}"
  end

  def approve_manually!(admin)
    update!(status: "verified", reviewed_by: admin, reviewed_at: Time.current)
  end
end
