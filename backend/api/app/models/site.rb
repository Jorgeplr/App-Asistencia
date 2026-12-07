class Site < ApplicationRecord
  has_many :employees, dependent: :restrict_with_error
  has_many :attendance_records, dependent: :restrict_with_error

  validates :name, presence: true, uniqueness: true
  validates :latitude, presence: true, numericality: { greater_than_or_equal_to: -90, less_than_or_equal_to: 90 }
  validates :longitude, presence: true, numericality: { greater_than_or_equal_to: -180, less_than_or_equal_to: 180 }
  validates :radius_m, presence: true, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: 10_000 }
  validate :timezone_must_exist

  def time_zone
    ActiveSupport::TimeZone[timezone] || Time.zone
  end

  def google_maps_url
    "https://www.google.com/maps?q=#{latitude},#{longitude}"
  end

  private

  def timezone_must_exist
    errors.add(:timezone, :invalid) if timezone.blank? || ActiveSupport::TimeZone[timezone].nil?
  end
end
