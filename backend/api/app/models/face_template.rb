class FaceTemplate < ApplicationRecord
  POSES = %w[front left right].freeze

  belongs_to :employee
  belongs_to :reviewed_by, class_name: "AdminUser", optional: true
  has_one_attached :photo

  enum :pose, POSES.index_with(&:itself), prefix: :pose, validate: true
  enum :status, { pending: "pending", approved: "approved", rejected: "rejected" }, validate: true

  validates :embedding, presence: true
end
