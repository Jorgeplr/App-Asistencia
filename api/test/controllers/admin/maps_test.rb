require "test_helper"

class Admin::MapsTest < ActionDispatch::IntegrationTest
  setup do
    @admin = AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    @employee = create_employee(code: "EMP001", first_name: "Ana")
    post admin_session_path, params: { email: @admin.email, password: "supersecreta" }
  end

  def map_config(kind)
    node = css_select("[data-map='#{kind}']").first
    assert node, "no se encontró el mapa #{kind}"
    JSON.parse(node["data-map-config"])
  end

  test "site form renders a picker bound to the coordinate fields" do
    get edit_admin_site_path(@employee.site)
    assert_response :success

    config = map_config("site-picker")
    assert_equal({ "lat" => "site_latitude", "lng" => "site_longitude", "radius" => "site_radius_m" }, config["fields"])
    assert_in_delta @employee.site.latitude.to_f, config.dig("site", "lat"), 1e-7
    assert_equal @employee.site.radius_m, config.dig("site", "radius")
    assert_equal MapsHelper::DEFAULT_STYLE_URL, config["style"]
    # MapLibre se carga una sola vez, con versión fija e integridad.
    assert_select "script[src*='maplibre-gl@#{MapsHelper::MAPLIBRE_VERSION}'][integrity]", count: 1
    assert_select "button[data-map-locate='site-map']"
  end

  test "new site picker starts without coordinates" do
    get new_admin_site_path
    assert_response :success
    config = map_config("site-picker")
    assert_nil config.dig("site", "lat")
    assert config["default_center"].present?
  end

  test "record detail shows the point, its accuracy and the site geofence" do
    record = build_record(@employee, status: "rejected", rejection_reason: "outside_geofence",
                                     latitude: -2.18, longitude: -79.93, accuracy_m: 25)
    get admin_attendance_record_path(record)
    assert_response :success

    config = map_config("record")
    assert_equal [@employee.site.name], config["sites"].map { |s| s["name"] }
    point = config["points"].sole
    assert_in_delta(-2.18, point["lat"], 1e-7)
    assert_in_delta 25.0, point["accuracy"], 1e-6
    assert_equal MapsHelper::STATUS_COLORS["rejected"], point["color"]
  end

  test "record without location has no map" do
    record = build_record(@employee, latitude: nil, longitude: nil)
    get admin_attendance_record_path(record)
    assert_response :success
    assert_select "[data-map]", count: 0
    assert_select "script[src*='maplibre-gl']", count: 0
  end

  test "dashboard maps today's records with popups and skips older ones" do
    today = build_record(@employee, status: "verified")
    build_record(@employee, captured_at: 3.days.ago)
    build_record(@employee, latitude: nil, longitude: nil)

    get admin_root_path
    assert_response :success

    config = map_config("overview")
    assert_equal 1, config["points"].size
    point = config["points"].first
    assert_equal @employee.full_name, point["title"]
    assert_equal admin_attendance_record_path(today), point["url"]
    assert_includes point["lines"], "Verificada"
  end

  test "map style can be swapped by environment" do
    ENV["MAP_STYLE_URL"] = "https://tiles.example.com/style.json"
    get edit_admin_site_path(@employee.site)
    assert_equal "https://tiles.example.com/style.json", map_config("site-picker")["style"]
  ensure
    ENV.delete("MAP_STYLE_URL")
  end

  test "employee names are JSON-escaped in the map config" do
    @employee.update!(first_name: "<script>alert(1)</script>")
    build_record(@employee)

    get admin_root_path
    assert_response :success
    refute_includes response.body, "<script>alert(1)</script>"
    assert_includes map_config("overview")["points"].first["title"], "<script>alert(1)</script>"
  end
end
