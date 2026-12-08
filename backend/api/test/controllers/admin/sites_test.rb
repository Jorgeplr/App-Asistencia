require "test_helper"

class Admin::SitesTest < ActionDispatch::IntegrationTest
  setup do
    @previous_key = ENV["GOOGLE_MAPS_API_KEY"]
    ENV["GOOGLE_MAPS_API_KEY"] = "test-browser-key"
    AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    post admin_session_path, params: { email: "rrhh@empresa.com", password: "supersecreta" }
  end

  teardown { @previous_key ? ENV["GOOGLE_MAPS_API_KEY"] = @previous_key : ENV.delete("GOOGLE_MAPS_API_KEY") }

  def picker_config
    JSON.parse(css_select("[data-map='site-picker']").first["data-map-config"])
  end

  test "new site starts at the point chosen on the map" do
    get new_admin_site_path(lat: "-2.1801234", lng: "-79.9012345")
    assert_response :success
    assert_in_delta(-2.1801234, picker_config.dig("site", "lat"), 1e-7)
    assert_select "input#site_latitude[value=?]", "-2.1801234"
  end

  test "invalid map coordinates are ignored" do
    get new_admin_site_path(lat: "999", lng: "abc")
    assert_nil picker_config.dig("site", "lat")
  end

  test "the form offers circle or polygon" do
    get new_admin_site_path
    assert_select "input[type=radio][name='site[shape]'][value=circle][checked]"
    assert_select "input[type=radio][name='site[shape]'][value=polygon]"
    assert_select "input[type=hidden]#site_polygon"
    assert_equal({ "lat" => "site_latitude", "lng" => "site_longitude", "radius" => "site_radius_m",
                   "shape" => "site[shape]", "polygon" => "site_polygon" }, picker_config["fields"])
  end

  test "polygon option is disabled without a maps key" do
    ENV.delete("GOOGLE_MAPS_API_KEY")
    get new_admin_site_path
    assert_select "input[type=radio][value=polygon][disabled]"
  end

  test "create a polygon site" do
    assert_difference -> { Site.count }, 1 do
      post admin_sites_path, params: { site: {
        name: "Bodega", shape: "polygon", polygon: l_polygon.to_json,
        latitude: "0", longitude: "0", radius_m: "", timezone: "America/Guayaquil"
      } }
    end
    assert_redirected_to admin_sites_path
    site = Site.find_by!(name: "Bodega")
    assert site.polygon_shape?
    assert_equal 144, site.radius_m
    follow_redirect!
    assert_select "td", text: "Polígono de 6 puntos"
  end

  test "invalid polygon re-renders the form with the error" do
    post admin_sites_path, params: { site: {
      name: "Mala", shape: "polygon", polygon: l_polygon.first(2).to_json,
      latitude: "0", longitude: "0", radius_m: "150", timezone: "America/Guayaquil"
    } }
    assert_response :unprocessable_entity
    assert_select ".errors", text: /Área debe tener entre 3 y 50 puntos/
  end

  test "switching a polygon site back to circle" do
    site = create_site(shape: "polygon", polygon: square_polygon)
    patch admin_site_path(site), params: { site: { shape: "circle", radius_m: "120", latitude: "-2.17", longitude: "-79.92" } }
    site.reload
    assert_equal "circle", site.shape
    assert_nil site.polygon
    assert_equal 120, site.radius_m
  end
end
