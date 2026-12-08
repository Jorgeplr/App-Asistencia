require "test_helper"

class SiteTest < ActiveSupport::TestCase
  test "valid site" do
    assert create_site.persisted?
  end

  test "validates coordinates, radius and timezone" do
    site = Site.new(name: "X", latitude: 120, longitude: -200, radius_m: 0, timezone: "Marte/Olympus")
    assert_not site.valid?
    %i[latitude longitude radius_m timezone].each { |attr| assert site.errors[attr].any?, attr }
  end

  test "google maps url" do
    assert_equal "https://www.google.com/maps?q=-2.170998,-79.922359", create_site.google_maps_url
  end

  def polygon_site(points, **attrs)
    Site.new({ name: "Poli", latitude: 0, longitude: 0, radius_m: 150, timezone: "America/Guayaquil",
               shape: "polygon", polygon: points }.merge(attrs))
  end

  test "existing sites are circles" do
    assert_equal "circle", create_site.shape
  end

  test "polygon site derives centroid and enclosing radius" do
    site = polygon_site(l_polygon)
    assert site.save, site.errors.full_messages.to_sentence
    exp_lat, exp_lng = offset_m(83.333, 83.333)
    assert_in_delta exp_lat, site.latitude.to_f, 1e-6
    assert_in_delta exp_lng, site.longitude.to_f, 1e-6
    assert_equal 144, site.radius_m
    assert site.polygon_shape?
  end

  test "polygon accepts a JSON string from the form" do
    site = polygon_site(square_polygon.to_json)
    assert site.valid?, site.errors.full_messages.to_sentence
    assert_equal 4, site.polygon.size
  end

  test "polygon validations" do
    cases = {
      "debe tener entre 3 y 50 puntos" => square_polygon.first(2),
      "no puede tener lados que se cruzan" => [[0, 0], [200, 200], [200, 0], [0, 200]].map { |x, y| offset_m(x, y) },
      "no puede tener todos los puntos en línea" => [offset_m(0, 0), offset_m(100, 0), offset_m(200, 0)],
      "es demasiado grande: los puntos deben estar a menos de 10 km del centro" =>
        [[0, 0], [25_000, 0], [25_000, 25_000]].map { |x, y| offset_m(x, y) },
      "no es válida" => "{no es json"
    }
    cases.each do |message, points|
      site = polygon_site(points)
      assert_not site.valid?, message
      assert_includes site.errors[:polygon], message
    end
    assert_includes polygon_site(Array.new(51) { |i| offset_m(i, i * i) }).tap(&:valid?).errors[:polygon],
                    "debe tener entre 3 y 50 puntos"
  end

  test "a circle ignores and clears the polygon" do
    site = create_site(shape: "circle", polygon: "{basura")
    assert site.persisted?
    assert_nil site.polygon
  end

  test "shape must be circle or polygon" do
    site = Site.new(name: "X", latitude: 0, longitude: 0, radius_m: 1, timezone: "America/Guayaquil", shape: "hexagono")
    assert_not site.valid?
    assert site.errors[:shape].any?
  end
end
