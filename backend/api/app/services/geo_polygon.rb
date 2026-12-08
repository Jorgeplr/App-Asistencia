# Geometría de geocercas poligonales sobre un plano local equirectangular en metros.
# A la escala de una sede (≤ 10 km) el error es despreciable. Misma lógica que
# frontend/mobile/src/features/location/polygon.ts: si cambias una, cambia la otra.
#
# Un polígono es una lista abierta de [lat, lng] (sin repetir el primer punto).
module GeoPolygon
  M_PER_DEG = Geofence::EARTH_RADIUS_M * Math::PI / 180

  module_function

  def to_xy(lat, lng, origin)
    [
      (lng.to_f - origin[1]) * M_PER_DEG * Math.cos(origin[0] * Math::PI / 180),
      (lat.to_f - origin[0]) * M_PER_DEG
    ]
  end

  def from_xy(x, y, origin)
    [origin[0] + y / M_PER_DEG, origin[1] + x / (M_PER_DEG * Math.cos(origin[0] * Math::PI / 180))]
  end

  def project(points, origin)
    points.map { |lat, lng| to_xy(lat, lng, origin) }
  end

  def origin_of(points)
    [points.first[0].to_f, points.first[1].to_f]
  end

  # Área con signo (fórmula del cordón), en m².
  def signed_area(xy)
    xy.each_index.sum do |i|
      x1, y1 = xy[i]
      x2, y2 = xy[(i + 1) % xy.size]
      x1 * y2 - x2 * y1
    end / 2.0
  end

  def area_m2(points)
    signed_area(project(points, origin_of(points))).abs
  end

  # Centroide del área (no el promedio de vértices). nil si el área es ~0.
  def centroid(points)
    origin = origin_of(points)
    xy = project(points, origin)
    area = signed_area(xy)
    return nil if area.abs < 1.0

    cx = cy = 0.0
    xy.each_index do |i|
      x1, y1 = xy[i]
      x2, y2 = xy[(i + 1) % xy.size]
      cross = x1 * y2 - x2 * y1
      cx += (x1 + x2) * cross
      cy += (y1 + y2) * cross
    end
    from_xy(cx / (6 * area), cy / (6 * area), origin)
  end

  # Ray casting con el punto en el origen del plano. El borde exacto puede caer de
  # cualquier lado: la tolerancia por precisión GPS lo cubre.
  def contains?(points, lat, lng)
    xy = project(points, [lat.to_f, lng.to_f])
    inside = false
    xy.each_index do |i|
      xi, yi = xy[i]
      xj, yj = xy[i - 1]
      next unless (yi > 0) != (yj > 0)

      inside = !inside if xi + (0 - yi) * (xj - xi) / (yj - yi) > 0
    end
    inside
  end

  def distance_to_edge_m(points, lat, lng)
    xy = project(points, [lat.to_f, lng.to_f])
    xy.each_index.map { |i| distance_from_origin_to_segment(xy[i - 1], xy[i]) }.min
  end

  def distance_from_origin_to_segment(a, b)
    dx = b[0] - a[0]
    dy = b[1] - a[1]
    len2 = dx * dx + dy * dy
    t = len2.zero? ? 0.0 : (-(a[0] * dx + a[1] * dy) / len2).clamp(0.0, 1.0)
    Math.hypot(a[0] + t * dx, a[1] + t * dy)
  end

  # Ningún par de lados no adyacentes se cruza.
  def simple?(points)
    xy = project(points, origin_of(points))
    n = xy.size
    edges = Array.new(n) { |i| [xy[i], xy[(i + 1) % n]] }
    (0...n).each do |i|
      ((i + 2)...n).each do |j|
        next if i.zero? && j == n - 1 # el primero y el último son adyacentes

        return false if segments_cross?(*edges[i], *edges[j])
      end
    end
    true
  end

  def segments_cross?(p1, p2, p3, p4)
    d1 = cross(p3, p4, p1)
    d2 = cross(p3, p4, p2)
    d3 = cross(p1, p2, p3)
    d4 = cross(p1, p2, p4)
    ((d1 > 0) != (d2 > 0)) && ((d3 > 0) != (d4 > 0))
  end

  def cross(a, b, c)
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  end
end
