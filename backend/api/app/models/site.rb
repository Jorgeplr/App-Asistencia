class Site < ApplicationRecord
  SHAPES = %w[circle polygon].freeze
  POLYGON_POINTS = (3..50)
  MAX_RADIUS_M = 10_000

  has_many :employees, dependent: :restrict_with_error
  has_many :attendance_records, dependent: :restrict_with_error
  has_many :holidays, dependent: :delete_all

  before_validation :derive_geometry

  validates :name, presence: true, uniqueness: true
  validates :shape, inclusion: { in: SHAPES }
  validates :latitude, presence: true, numericality: { greater_than_or_equal_to: -90, less_than_or_equal_to: 90 }
  validates :longitude, presence: true, numericality: { greater_than_or_equal_to: -180, less_than_or_equal_to: 180 }
  validates :radius_m, presence: true, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: MAX_RADIUS_M },
                       unless: :polygon_shape?
  validate :timezone_must_exist
  validate :polygon_must_be_valid, if: :polygon_shape?

  def polygon_shape?
    shape == "polygon"
  end

  # Desde el formulario llega como texto JSON; desde código, como arreglo.
  def polygon=(value)
    @polygon_unparseable = false
    value = value.strip.empty? ? nil : JSON.parse(value) if value.is_a?(String)
    super(value)
  rescue JSON::ParserError
    @polygon_unparseable = true
    super(nil)
  end

  def time_zone
    ActiveSupport::TimeZone[timezone] || Time.zone
  end

  def google_maps_url
    "https://www.google.com/maps?q=#{latitude},#{longitude}"
  end

  private

  # Polígono: el centro guardado es su centroide y radius_m el círculo que lo envuelve
  # (así una app que solo entiende círculos sigue avisando de forma aproximada).
  def derive_geometry
    unless polygon_shape?
      self.polygon = nil # un círculo no guarda polígono (y descarta un JSON inválido)
      return
    end
    return unless polygon_points_valid? && POLYGON_POINTS.cover?(polygon.size)

    points = polygon.map { |lat, lng| [lat.to_f.round(7), lng.to_f.round(7)] }
    write_attribute(:polygon, points)
    center = GeoPolygon.centroid(points)
    return if center.nil?

    self.latitude, self.longitude = center.map { |v| v.round(7) }
    self.radius_m = [points.map { |lat, lng| Geofence.distance_m(center[0], center[1], lat, lng) }.max.ceil, 1].max
  end

  def polygon_points_valid?
    polygon.is_a?(Array) && polygon.all? do |p|
      p.is_a?(Array) && p.size == 2 && p.all?(Numeric) && p[0].between?(-90, 90) && p[1].between?(-180, 180)
    end
  end

  def polygon_must_be_valid
    return errors.add(:polygon, "no es válida") if @polygon_unparseable || !polygon_points_valid?
    return errors.add(:polygon, "debe tener entre 3 y 50 puntos") unless POLYGON_POINTS.cover?(polygon.size)
    return errors.add(:polygon, "no puede tener lados que se cruzan") unless GeoPolygon.simple?(polygon)
    return errors.add(:polygon, "no puede tener todos los puntos en línea") if GeoPolygon.centroid(polygon).nil?

    if radius_m.to_i > MAX_RADIUS_M
      errors.add(:polygon, "es demasiado grande: los puntos deben estar a menos de 10 km del centro")
    end
  end

  def timezone_must_exist
    errors.add(:timezone, :invalid) if timezone.blank? || ActiveSupport::TimeZone[timezone].nil?
  end
end
