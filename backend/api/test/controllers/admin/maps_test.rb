require "test_helper"

class Admin::MapsTest < ActionDispatch::IntegrationTest
  setup do
    @previous_env = ENV.to_h.slice("MAP_TILE_URL", "MAP_TILE_ATTRIBUTION")
    ENV.delete("MAP_TILE_URL")
    ENV.delete("MAP_TILE_ATTRIBUTION")
    @admin = AdminUser.create!(email: "rrhh@empresa.com", password: "supersecreta")
    @employee = create_employee(code: "EMP001", first_name: "Ana")
    post admin_session_path, params: { email: @admin.email, password: "supersecreta" }
  end

  teardown do
    %w[MAP_TILE_URL MAP_TILE_ATTRIBUTION].each { |k| @previous_env.key?(k) ? ENV[k] = @previous_env[k] : ENV.delete(k) }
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
    assert_equal({ "lat" => "site_latitude", "lng" => "site_longitude", "radius" => "site_radius_m",
                   "shape" => "site[shape]", "polygon" => "site_polygon" }, config["fields"])
    assert_in_delta @employee.site.latitude.to_f, config.dig("site", "lat"), 1e-7
    assert_equal @employee.site.radius_m, config.dig("site", "radius")
    assert_equal MapsHelper::GEOCODER_URL, config["geocoder_url"]
    # OpenStreetMap por defecto, con su atribución (obligatoria por licencia).
    assert_equal MapsHelper::DEFAULT_TILE_URL, config.dig("tiles", "url")
    assert_includes config.dig("tiles", "attribution"), "OpenStreetMap"
    # Leaflet y MarkerCluster se cargan una sola vez, con versión fija y SRI; nada de Google.
    assert_select "script[src='https://unpkg.com/leaflet@#{MapsHelper::LEAFLET_VERSION}/dist/leaflet.js'][integrity][defer]", count: 1
    assert_select "link[href$='leaflet.css'][integrity]", count: 1
    assert_select "script[src*='leaflet.markercluster@#{MapsHelper::MARKERCLUSTER_VERSION}'][integrity]", count: 1
    assert_select "script[src*='googleapis']", count: 0
    assert_select "button[data-map-locate='site-map']"
    assert_select "[data-map-search='site-map'] input[type=search]"
    assert_select "[data-map-search='site-map'] button[type=button]"
  end

  test "new site picker starts without coordinates" do
    get new_admin_site_path
    assert_response :success
    config = map_config("site-picker")
    assert_nil config.dig("site", "lat")
    assert config["default_center"].present?
  end

  test "tile server comes from the environment" do
    ENV["MAP_TILE_URL"] = "https://tiles.example.com/{z}/{x}/{y}.png"
    ENV["MAP_TILE_ATTRIBUTION"] = "© Ejemplo"
    get admin_sites_path
    assert_equal({ "url" => "https://tiles.example.com/{z}/{x}/{y}.png", "attribution" => "© Ejemplo" },
                 map_config("overview")["tiles"])
  end

  test "record detail shows the point, its accuracy, the site geofence and a summary" do
    record = build_record(@employee, status: "rejected", rejection_reason: "outside_geofence",
                                     latitude: -2.18, longitude: -79.93, accuracy_m: 25,
                                     distance_m: 1180.4, within_geofence: false)
    get admin_attendance_record_path(record)
    assert_response :success

    config = map_config("record")
    assert_equal [@employee.site.name], config["sites"].map { |s| s["name"] }
    assert config["link_line"]
    point = config["points"].sole
    assert_in_delta(-2.18, point["lat"], 1e-7)
    assert_in_delta 25.0, point["accuracy"], 1e-6
    assert_equal "rejected", point["status"]
    assert_equal "Rechazada", point["label"]
    assert_select ".geo-stats dd.bad", text: /Fuera/
    assert_select ".geo-stats dd", text: "1180 m"
  end

  test "record without location has no map" do
    record = build_record(@employee, latitude: nil, longitude: nil)
    get admin_attendance_record_path(record)
    assert_response :success
    assert_select "[data-map]", count: 0
    assert_select "script[src*='leaflet']", count: 0
  end

  test "dashboard maps today's records with popups, filters and counts" do
    today = build_record(@employee, status: "verified")
    build_record(@employee, status: "flagged")
    build_record(@employee, captured_at: 3.days.ago)
    build_record(@employee, latitude: nil, longitude: nil)

    get admin_root_path
    assert_response :success

    config = map_config("overview")
    assert config["cluster"]
    assert_equal 2, config["points"].size
    point = config["points"].find { |p| p["status"] == "verified" }
    assert_equal @employee.full_name, point["title"]
    assert_equal admin_attendance_record_path(today), point["url"]
    assert_select "button.chip[data-map-filter='verified'][aria-pressed='true'] .count", text: "1"
    assert_select "button.chip[data-map-filter='flagged'] .count", text: "1"
    assert_select "button[data-map-fit]"
  end

  test "sites index shows every site with its shape and lets you create one from the map" do
    @employee.site.update!(shape: "polygon", polygon: square_polygon)
    get admin_sites_path
    assert_response :success
    config = map_config("overview")
    site = config["sites"].first
    assert_equal [@employee.site.name, "polygon", 4], [site["name"], site["shape"], site["polygon"].size]
    assert_equal new_admin_site_path, config["create_url"]
  end

  test "dashboard map does not offer creating sites" do
    get admin_root_path
    assert_nil map_config("overview")["create_url"]
  end

  test "maps need no API key" do
    get edit_admin_site_path(@employee.site)
    assert_response :success
    assert_select ".map.map-off", count: 0
    assert_select "[data-map='site-picker']"
    refute_match(/GOOGLE_MAPS/, response.body)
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
