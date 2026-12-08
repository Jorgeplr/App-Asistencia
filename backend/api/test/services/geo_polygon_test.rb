require "test_helper"

class GeoPolygonTest < ActiveSupport::TestCase
  test "area of the 200 m square" do
    assert_in_delta 40_000, GeoPolygon.area_m2(square_polygon), 1
  end

  test "centroid of the L is its area centroid, not the vertex average" do
    lat, lng = GeoPolygon.centroid(l_polygon)
    exp_lat, exp_lng = offset_m(83.333, 83.333)
    assert_in_delta exp_lat, lat, 1e-6
    assert_in_delta exp_lng, lng, 1e-6
  end

  test "centroid is nil for collinear points" do
    assert_nil GeoPolygon.centroid([offset_m(0, 0), offset_m(100, 0), offset_m(200, 0)])
  end

  test "contains points inside and not in the hole of the L" do
    assert GeoPolygon.contains?(l_polygon, *offset_m(50, 150))
    assert GeoPolygon.contains?(l_polygon, *offset_m(150, 50))
    assert_not GeoPolygon.contains?(l_polygon, *offset_m(150, 150))
    assert_not GeoPolygon.contains?(square_polygon, *offset_m(260, 100))
  end

  test "distance to the nearest edge" do
    assert_in_delta 60, GeoPolygon.distance_to_edge_m(square_polygon, *offset_m(260, 100)), 0.1
    assert_in_delta 50, GeoPolygon.distance_to_edge_m(l_polygon, *offset_m(150, 150)), 0.1
    # Fuera de una esquina: distancia al vértice (30, 40) → 50 m.
    assert_in_delta 50, GeoPolygon.distance_to_edge_m(square_polygon, *offset_m(230, 240)), 0.1
  end

  test "simple polygons have no crossing edges" do
    assert GeoPolygon.simple?(l_polygon)
    bow_tie = [[0, 0], [200, 200], [200, 0], [0, 200]].map { |x, y| offset_m(x, y) }
    assert_not GeoPolygon.simple?(bow_tie)
  end
end
