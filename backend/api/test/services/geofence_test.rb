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

  def polygon_site(points)
    Site.new(name: "P", timezone: "America/Guayaquil", shape: "polygon", polygon: points).tap(&:valid?)
  end

  def check_at(site, x, y, accuracy)
    lat, lng = offset_m(x, y)
    Geofence.check(site: site, latitude: lat, longitude: lng, accuracy_m: accuracy)
  end

  test "polygon: shared vectors" do
    sq = polygon_site(square_polygon)
    l = polygon_site(l_polygon)
    [
      [sq, 100, 100, 5, true, 0],
      [sq, 260, 100, 10, false, 60],
      [sq, 260, 100, 70, true, 60],
      [sq, 350, 100, 1000, false, 150],
      [l, 150, 150, 10, false, 50],
      [l, 150, 150, 60, true, 50],
      [l, 50, 150, 0, true, 0]
    ].each do |site, x, y, acc, within, outside_by|
      result = check_at(site, x, y, acc)
      assert_equal within, result.within, "(#{x}, #{y}) ±#{acc}"
      assert_in_delta outside_by, result.outside_by_m, 0.2, "(#{x}, #{y})"
    end
  end

  test "polygon distance_m is still measured to the stored center" do
    site = polygon_site(square_polygon)
    result = check_at(site, 100, 100, 5)
    assert_in_delta 0, result.distance_m, 0.5
  end

  test "circle reports how far outside the radius the point is" do
    # ~200 m al norte de una sede de 150 m → 50 m fuera.
    result = Geofence.check(site: @site, latitude: -2.169199, longitude: -79.922359, accuracy_m: 10)
    assert_in_delta 50, result.outside_by_m, 1
    assert_equal 0.0, Geofence.check(site: @site, latitude: -2.170998, longitude: -79.922359).outside_by_m
  end

  test "missing coordinates are outside" do
    result = Geofence.check(site: @site, latitude: nil, longitude: nil, accuracy_m: 5)
    assert_not result.within
    assert_nil result.distance_m
  end
end
