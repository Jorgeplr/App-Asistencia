require "test_helper"

class GeofenceTest < ActiveSupport::TestCase
  setup { @site = Site.new(latitude: -2.170998, longitude: -79.922359, radius_m: 150) }

  test "distance is zero at the same point" do
    assert_in_delta 0.0, Geofence.distance_m(-2.170998, -79.922359, -2.170998, -79.922359), 0.001
  end

  test "one degree of latitude is about 111.2 km" do
    assert_in_delta 111_195, Geofence.distance_m(0, 0, 1, 0), 50
  end

  test "inside the radius" do
    # ~100 m al norte
    result = Geofence.check(site: @site, latitude: -2.170099, longitude: -79.922359, accuracy_m: 5)
    assert result.within
    assert_in_delta 100, result.distance_m, 1
  end

  test "accuracy adds tolerance" do
    # ~200 m al norte: fuera con 10 m de precisión, dentro con 60 m (150 + 60 >= 200)
    lat = -2.169199
    assert_not Geofence.check(site: @site, latitude: lat, longitude: -79.922359, accuracy_m: 10).within
    assert Geofence.check(site: @site, latitude: lat, longitude: -79.922359, accuracy_m: 60).within
  end

  test "accuracy tolerance is capped at 100 m" do
    # ~300 m: 150 + min(1000, 100) = 250 < 300
    assert_not Geofence.check(site: @site, latitude: -2.168300, longitude: -79.922359, accuracy_m: 1000).within
  end

  test "missing coordinates are outside" do
    result = Geofence.check(site: @site, latitude: nil, longitude: nil, accuracy_m: 5)
    assert_not result.within
    assert_nil result.distance_m
  end
end
