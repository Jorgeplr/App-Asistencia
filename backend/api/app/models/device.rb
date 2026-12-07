class Device < ApplicationRecord
  belongs_to :employee
  has_many :refresh_tokens, dependent: :delete_all
  has_many :attendance_records, dependent: :nullify

  validates :device_uuid, presence: true, length: { maximum: 100 }
  validates :platform, inclusion: { in: %w[android ios] }, allow_blank: true
  validate :single_active_device, if: -> { revoked_at.nil? }

  scope :active, -> { where(revoked_at: nil) }

  def revoked?
    revoked_at.present?
  end

  private

  def single_active_device
    others = Device.active.where(employee_id: employee_id)
    others = others.where.not(id: id) if persisted?
    errors.add(:employee_id, "ya tiene un dispositivo activo") if others.exists?
  end
end
