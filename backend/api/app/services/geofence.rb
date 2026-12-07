# Distancia haversine en metros y regla de geocerca del contrato:
# fuera si distance_m > radius_m + min(accuracy_m, 100).
module Geofence
  EARTH_RADIUS_M = 6_371_008.8
  MAX_ACCURACY_ALLOWANCE_M = 100.0

  Result = Data.define(:distance_m, :within)

  module_function

  def distance_m(lat1, lon1, lat2, lon2)
    rad = Math::PI / 180
    dlat = (lat2.to_f - lat1.to_f) * rad
    dlon = (lon2.to_f - lon1.to_f) * rad
    a = Math.sin(dlat / 2)**2 +
        Math.cos(lat1.to_f * rad) * Math.cos(lat2.to_f * rad) * Math.sin(dlon / 2)**2
    2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a.clamp(0.0, 1.0)))
  end

  def check(site:, latitude:, longitude:, accuracy_m: nil)
    return Result.new(distance_m: nil, within: false) if latitude.nil? || longitude.nil?

    distance = distance_m(site.latitude, site.longitude, latitude, longitude)
    allowance = [[accuracy_m.to_f, 0.0].max, MAX_ACCURACY_ALLOWANCE_M].min
    Result.new(distance_m: distance.round(1), within: distance <= site.radius_m + allowance)
  end
end
