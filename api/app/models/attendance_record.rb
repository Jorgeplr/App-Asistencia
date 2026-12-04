class AttendanceRecord < ApplicationRecord
  STATUSES = %w[pending verified rejected flagged].freeze
  KINDS = %w[check_in check_out].freeze

  belongs_to :employee
  belongs_to :site
  belongs_to :device, optional: true
  belongs_to :reviewed_by, class_name: "AdminUser", optional: true
  has_one_attached :photo

  enum :kind, KINDS.index_with(&:itself), validate: true
  enum :status, STATUSES.index_with(&:itself), validate: true

  validates :client_uuid, presence: true, uniqueness: { scope: :employee_id }, length: { maximum: 64 }
  validates :captured_at, :received_at, presence: true
  validates :photo, presence: true, on: :create

  scope :recent_first, -> { order(captured_at: :desc, id: :desc) }
  scope :awaiting_review, -> { where(status: %w[flagged rejected], reviewed_at: nil) }

  def time_zone
    site&.time_zone || Time.zone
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
