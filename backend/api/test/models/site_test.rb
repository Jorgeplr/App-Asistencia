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
end
