# Sedes con geocerca de círculo o polígono: plan de implementación

> **Para agentes:** sub-skill requerido: superpowers:executing-plans (ejecución en línea). Los pasos usan casillas (`- [ ]`).

**Objetivo:** que RRHH cree sedes desde el mapa y delimite su geocerca con un círculo o con un polígono dibujado, y que servidor y app apliquen la misma regla.

**Arquitectura:**
- Un módulo puro `GeoPolygon` (Ruby) y `polygon.ts` (TypeScript) implementan la misma geometría sobre un plano local en metros.
- `Geofence.check` y `checkGeofence` eligen la regla según `site.shape`.
- El modelo `Site` deriva el centroide y el radio envolvente del polígono.
- El panel dibuja y edita con `google.maps.Polygon` editable, sin `DrawingManager`, que Google retiró.

**Stack:** Rails 8 + Postgres (jsonb), Minitest (Docker), Google Maps JS API (geometry), Expo SDK 58 + react-native-maps, Jest.

**Diseño aprobado:** [specs/2026-12-07-sedes-poligono-design.md](../specs/2026-12-07-sedes-poligono-design.md)

**Restricciones:**
- Rama `feat/sedes-poligono`.
- No compilar la app: verificar con `bunx tsc --noEmit`, `bunx expo lint` y `bunx jest`.
- Tests de Rails: `docker compose --profile test run --rm api-test` (desde la raíz del repo).
- Para correr un solo archivo: `docker compose --profile test run --rm api-test bash -c "bin/rails db:prepare && bin/rails test test/ruta_test.rb"`.

## Vectores de prueba compartidos (Ruby y Jest usan los mismos)

Origen `O = (-2.170998, -79.922359)`. Para convertir metros a grados se usan `x` (este) e `y` (norte), con `M = 6_371_008.8 · π / 180 = 111_195.0797` metros por grado:

```
lat = O.lat + y / M
lng = O.lng + x / (M · cos(O.lat · π/180))
```

- **Cuadrado** `SQ`: (0,0), (200,0), (200,200), (0,200).
- **L** `L`: (0,0), (200,0), (200,100), (100,100), (100,200), (0,200). Área 30 000 m², centroide (83,33; 83,33) y radio envolvente 144 m.

| Caso | Polígono | Punto (x,y) | Precisión | Dentro | outside_by_m |
|---|---|---|---|---|---|
| dentro | SQ | (100,100) | 5 | sí | 0 |
| fuera | SQ | (260,100) | 10 | no | 60 |
| fuera, cubierto por el margen | SQ | (260,100) | 70 | sí | 60 |
| margen máximo de 100 m | SQ | (350,100) | 1000 | no | 150 |
| hueco de la L | L | (150,150) | 10 | no | 50 |
| hueco de la L, con margen | L | (150,150) | 60 | sí | 50 |
| brazo de la L | L | (50,150) | 0 | sí | 0 |

---

## Mapa de archivos

| Archivo | Cambio |
|---|---|
| `backend/api/db/migrate/20261207120000_add_shape_to_sites.rb` | crear: `shape`, `polygon` |
| `backend/api/db/schema.rb` | regenerado por la migración |
| `backend/api/app/services/geo_polygon.rb` | crear: geometría plana pura |
| `backend/api/app/services/geofence.rb` | regla por forma y `outside_by_m` |
| `backend/api/app/models/site.rb` | `shape`, setter `polygon=`, derivación y validaciones |
| `backend/api/config/locales/es.yml` | atributos `shape` y `polygon` |
| `backend/api/app/presenters/employee_presenter.rb` | `shape` y `polygon` en `site` |
| `backend/api/app/controllers/admin/sites_controller.rb` | `lat`/`lng` en `new` y params nuevos |
| `backend/api/app/helpers/maps_helper.rb` | `site_geo` con forma; `create_url`; campos del picker |
| `backend/api/app/helpers/admin_helper.rb` | `geofence_label(site)` |
| `backend/api/app/helpers/icons_helper.rb` | iconos `circle` y `pentagon` |
| `backend/api/app/views/admin/shared/_map_assets.html.erb` | dibujar polígonos, *Crear sede aquí*, editor de polígono |
| `backend/api/app/views/admin/sites/_form.html.erb` | selector de forma, controles del polígono |
| `backend/api/app/views/admin/sites/index.html.erb` | columna Geocerca, `create_url` |
| `backend/api/app/views/admin/attendance_records/show.html.erb` | etiqueta de la geocerca |
| `backend/api/app/views/layouts/admin.html.erb` | CSS `.segmented` y `.polygon-tools` |
| `backend/api/test/test_helper.rb` | helper `offset_m` |
| `backend/api/test/services/geo_polygon_test.rb` | crear |
| `backend/api/test/services/geofence_test.rb` | casos de polígono |
| `backend/api/test/models/site_test.rb` | derivación y validaciones |
| `backend/api/test/controllers/admin/sites_test.rb` | crear: flujo del panel |
| `backend/api/test/controllers/admin/maps_test.rb` | configuración con forma y `create_url` |
| `backend/api/test/controllers/api/v1/auth_test.rb` | claves de `site` |
| `docs/api/CONTRATO-API.md` | campos y regla |
| `frontend/mobile/src/features/location/polygon.ts` | crear: misma geometría |
| `frontend/mobile/src/features/location/__tests__/polygon.test.ts` | crear |
| `frontend/mobile/src/features/location/geofence.ts` | regla por forma, `isPolygonSite`, `outside_by_m` |
| `frontend/mobile/src/features/location/__tests__/geofence.test.ts` | casos de polígono |
| `frontend/mobile/src/features/location/index.ts` | exportar `isPolygonSite` |
| `frontend/mobile/src/shared/api/types.ts` | `Site.shape` y `Site.polygon` |
| `frontend/mobile/src/features/location/SiteMap.tsx` | dibujar el polígono |
| `frontend/mobile/src/features/attendance/screens/MarkScreen.tsx` | textos de aviso |
| `frontend/mobile/src/features/profile/screens/ProfileScreen.tsx` | texto de la sede |

---

### Tarea 1: geometría `GeoPolygon` (Ruby)

**Archivos:** crear `backend/api/app/services/geo_polygon.rb` y `backend/api/test/services/geo_polygon_test.rb`; modificar `backend/api/test/test_helper.rb`.

- [ ] **Paso 1: helper de pruebas.** En `test/test_helper.rb`, dentro de `module TestFactories`, debajo de `DIMS = 128`:

```ruby
  ORIGIN = [-2.170998, -79.922359].freeze
  M_PER_DEG = 6_371_008.8 * Math::PI / 180

  # [lat, lng] a `x` metros al este y `y` metros al norte de `origin`.
  def offset_m(x, y, origin: ORIGIN)
    [origin[0] + y / M_PER_DEG, origin[1] + x / (M_PER_DEG * Math.cos(origin[0] * Math::PI / 180))]
  end

  def square_polygon = [[0, 0], [200, 0], [200, 200], [0, 200]].map { |x, y| offset_m(x, y) }
  def l_polygon = [[0, 0], [200, 0], [200, 100], [100, 100], [100, 200], [0, 200]].map { |x, y| offset_m(x, y) }
```

- [ ] **Paso 2: test que falla.** `test/services/geo_polygon_test.rb`:

```ruby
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
```

- [ ] **Paso 3:** correr el archivo. Esperado: FAIL con `uninitialized constant GeoPolygonTest::GeoPolygon`.

- [ ] **Paso 4: implementación.** `app/services/geo_polygon.rb`:

```ruby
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
```

- [ ] **Paso 5:** correr el archivo. Esperado: PASS (6 tests).
- [ ] **Paso 6: commit** `feat(api): geometría de polígonos para geocercas`.

### Tarea 2: migración y modelo `Site`

**Archivos:** crear `db/migrate/20261207120000_add_shape_to_sites.rb`; modificar `app/models/site.rb`, `config/locales/es.yml`, `test/models/site_test.rb` y `db/schema.rb` (regenerado).

- [ ] **Paso 1: migración.**

```ruby
class AddShapeToSites < ActiveRecord::Migration[8.0]
  def change
    add_column :sites, :shape, :string, null: false, default: "circle"
    add_column :sites, :polygon, :jsonb
  end
end
```

Ejecutar `docker compose --profile test run --rm api-test bin/rails db:migrate` (migra la base de test y regenera `db/schema.rb` en el volumen). Comprobar que `db/schema.rb` tenga `t.string "shape", default: "circle", null: false` y `t.jsonb "polygon"`.

- [ ] **Paso 2: tests que fallan.** Agregar a `test/models/site_test.rb`:

```ruby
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
```

- [ ] **Paso 3:** correr `test/models/site_test.rb`. Esperado: FAIL.

- [ ] **Paso 4: modelo.** Reemplazar `app/models/site.rb`:

```ruby
class Site < ApplicationRecord
  SHAPES = %w[circle polygon].freeze
  POLYGON_POINTS = (3..50)
  MAX_RADIUS_M = 10_000

  has_many :employees, dependent: :restrict_with_error
  has_many :attendance_records, dependent: :restrict_with_error

  before_validation :derive_geometry

  validates :name, presence: true, uniqueness: true
  validates :shape, inclusion: { in: SHAPES }
  validates :latitude, presence: true, numericality: { greater_than_or_equal_to: -90, less_than_or_equal_to: 90 }
  validates :longitude, presence: true, numericality: { greater_than_or_equal_to: -180, less_than_or_equal_to: 180 }
  validates :radius_m, presence: true, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: MAX_RADIUS_M },
                       unless: :polygon_shape?
  validate :timezone_must_exist
  validate :polygon_must_be_valid, if: :polygon_shape?

  def polygon_shape?
    shape == "polygon"
  end

  # Desde el formulario llega como texto JSON; desde código, como arreglo.
  def polygon=(value)
    @polygon_unparseable = false
    if value.is_a?(String)
      value = value.strip.empty? ? nil : JSON.parse(value)
    end
    super(value)
  rescue JSON::ParserError
    @polygon_unparseable = true
    super(nil)
  end

  def time_zone
    ActiveSupport::TimeZone[timezone] || Time.zone
  end

  def google_maps_url
    "https://www.google.com/maps?q=#{latitude},#{longitude}"
  end

  private

  # Polígono: el centro guardado es su centroide y radius_m el círculo que lo envuelve
  # (así una app que solo entiende círculos sigue avisando de forma aproximada).
  def derive_geometry
    unless polygon_shape?
      self.polygon = nil # un círculo no guarda polígono (y descarta un JSON inválido)
      return
    end
    return unless polygon_points_valid? && POLYGON_POINTS.cover?(polygon.size)

    points = polygon.map { |lat, lng| [lat.to_f.round(7), lng.to_f.round(7)] }
    write_attribute(:polygon, points)
    center = GeoPolygon.centroid(points)
    return if center.nil?

    self.latitude, self.longitude = center.map { |v| v.round(7) }
    self.radius_m = [points.map { |lat, lng| Geofence.distance_m(center[0], center[1], lat, lng) }.max.ceil, 1].max
  end

  def polygon_points_valid?
    polygon.is_a?(Array) && polygon.all? do |p|
      p.is_a?(Array) && p.size == 2 && p.all?(Numeric) && p[0].between?(-90, 90) && p[1].between?(-180, 180)
    end
  end

  def polygon_must_be_valid
    return errors.add(:polygon, "no es válida") if @polygon_unparseable || !polygon_points_valid?
    return errors.add(:polygon, "debe tener entre 3 y 50 puntos") unless POLYGON_POINTS.cover?(polygon.size)
    return errors.add(:polygon, "no puede tener lados que se cruzan") unless GeoPolygon.simple?(polygon)
    return errors.add(:polygon, "no puede tener todos los puntos en línea") if GeoPolygon.centroid(polygon).nil?

    if radius_m.to_i > MAX_RADIUS_M
      errors.add(:polygon, "es demasiado grande: los puntos deben estar a menos de 10 km del centro")
    end
  end

  def timezone_must_exist
    errors.add(:timezone, :invalid) if timezone.blank? || ActiveSupport::TimeZone[timezone].nil?
  end
end
```

- [ ] **Paso 5: locale.** En `config/locales/es.yml`, dentro de `attributes: site:`, debajo de `radius_m`:

```yaml
        shape: "Forma"
        polygon: "Área"
```

- [ ] **Paso 6:** correr `test/models/site_test.rb`. Esperado: PASS.
- [ ] **Paso 7: commit** `feat(api): sedes con forma de círculo o polígono` (migración, `schema.rb`, modelo, locale y test).

### Tarea 3: regla de geocerca por forma

**Archivos:** `app/services/geofence.rb`, `test/services/geofence_test.rb`.

- [ ] **Paso 1: tests que fallan.** Agregar a `test/services/geofence_test.rb`:

```ruby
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
      [sq, 260, 100, 60, true, 60],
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
```

- [ ] **Paso 2:** correr el archivo. Esperado: FAIL (`outside_by_m` no existe).

- [ ] **Paso 3: implementación.** Reemplazar `app/services/geofence.rb`:

```ruby
# Distancia haversine en metros y regla de geocerca del contrato, con
# allowance = min(accuracy_m, 100):
#   círculo:  fuera si distance_m > radius_m + allowance
#   polígono: fuera si el punto no está dentro y su distancia al borde > allowance
# distance_m es siempre la distancia al centro guardado de la sede (centroide si es polígono).
module Geofence
  EARTH_RADIUS_M = 6_371_008.8
  MAX_ACCURACY_ALLOWANCE_M = 100.0

  Result = Data.define(:distance_m, :within, :outside_by_m)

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
    return Result.new(distance_m: nil, within: false, outside_by_m: nil) if latitude.nil? || longitude.nil?

    distance = distance_m(site.latitude, site.longitude, latitude, longitude)
    allowance = [[accuracy_m.to_f, 0.0].max, MAX_ACCURACY_ALLOWANCE_M].min
    outside_by = outside_by_m(site, latitude, longitude, distance)
    Result.new(distance_m: distance.round(1), within: outside_by <= allowance, outside_by_m: outside_by.round(1))
  end

  def outside_by_m(site, latitude, longitude, distance)
    if site.polygon_shape? && site.polygon.present?
      return 0.0 if GeoPolygon.contains?(site.polygon, latitude, longitude)

      GeoPolygon.distance_to_edge_m(site.polygon, latitude, longitude)
    else
      [distance - site.radius_m, 0.0].max
    end
  end
end
```

- [ ] **Paso 4:** correr `test/services/geofence_test.rb` y luego la suite completa (el verificador usa `within`). Esperado: PASS.
- [ ] **Paso 5: commit** `feat(api): regla de geocerca para polígonos`.

### Tarea 4: API `/me` y contrato

**Archivos:** `app/presenters/employee_presenter.rb`, `test/controllers/api/v1/auth_test.rb`, `docs/api/CONTRATO-API.md`.

- [ ] **Paso 1: test que falla.** En `auth_test.rb`, test `"me returns the employee contract shape"`, cambiar la línea de claves de `site` por:

```ruby
    assert_equal %w[id latitude longitude name polygon radius_m shape timezone].sort, json["site"].keys.sort
    assert_equal "circle", json.dig("site", "shape")
    assert_nil json.dig("site", "polygon")
```

y agregar el test:

```ruby
  test "me sends the polygon of a polygon site" do
    @employee.site.update!(shape: "polygon", polygon: square_polygon)
    get "/api/v1/me", headers: auth_headers(login!(@employee))
    assert_equal "polygon", json.dig("site", "shape")
    assert_equal 4, json.dig("site", "polygon").size
    assert_kind_of Float, json.dig("site", "polygon", 0, 0)
  end
```

- [ ] **Paso 2:** correr. Esperado: FAIL.
- [ ] **Paso 3: presenter.** En `employee_presenter.rb`, dentro de `site: { … }`, después de `radius_m: site.radius_m,`:

```ruby
        shape: site.shape,
        polygon: site.polygon&.map { |lat, lng| [lat.to_f, lng.to_f] },
```

- [ ] **Paso 4:** correr. Esperado: PASS.
- [ ] **Paso 5: contrato.** En `docs/api/CONTRATO-API.md`:
  - En el ejemplo de `/me` (línea con `"site": {`), agregar `"shape": "circle", "polygon": null`.
  - Debajo del ejemplo, agregar la nota: "`shape` es `circle` o `polygon`. Con `polygon`, `polygon` es `[[lat, lng], …]` (3 a 50 puntos, sin repetir el primero); `latitude`/`longitude` son su centroide y `radius_m` el círculo que lo envuelve. Una app que no conozca `shape` puede usar el círculo como aviso aproximado."
  - En el paso 3 del verificador de rostro, reemplazar el paréntesis por: `(círculo: distance_m > radius_m + min(accuracy_m, 100); polígono: punto fuera del polígono y a más de min(accuracy_m, 100) m de su borde)`.
- [ ] **Paso 6: commit** `feat(api): /me incluye la forma de la geocerca`.

### Tarea 5: panel, servidor (controlador, helpers y vistas sin JS)

**Archivos:** `sites_controller.rb`, `maps_helper.rb`, `admin_helper.rb`, `icons_helper.rb`, `sites/_form.html.erb`, `sites/index.html.erb`, `attendance_records/show.html.erb`, `layouts/admin.html.erb`; tests en `test/controllers/admin/sites_test.rb` (nuevo) y `maps_test.rb`.

- [ ] **Paso 1: tests que fallan.** Crear `test/controllers/admin/sites_test.rb`:

```ruby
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
```

En `maps_test.rb`, reemplazar el test `"sites index shows every site on a map"` por:

```ruby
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
```

(Si `admin_root_path` no es la ruta del dashboard, usar la que use el test `"dashboard maps today's records…"` del mismo archivo.)

- [ ] **Paso 2:** correr ambos archivos. Esperado: FAIL.

- [ ] **Paso 3: controlador.** En `sites_controller.rb`:

```ruby
    def new
      @site = Site.new(radius_m: 150, timezone: "America/Guayaquil", **coordinates_from_map)
    end
```

```ruby
    def site_params
      params.require(:site).permit(:name, :latitude, :longitude, :radius_m, :timezone, :shape, :polygon)
    end

    # "Crear sede aquí" en el mapa de Sedes: ?lat=&lng=. Valores inválidos se ignoran.
    def coordinates_from_map
      lat = Float(params[:lat], exception: false)
      lng = Float(params[:lng], exception: false)
      return {} unless lat&.between?(-90, 90) && lng&.between?(-180, 180)

      { latitude: lat.round(7), longitude: lng.round(7) }
    end
```

- [ ] **Paso 4: `maps_helper.rb`.**

```ruby
  def site_geo(site)
    {
      name: site.name, lat: site.latitude&.to_f, lng: site.longitude&.to_f, radius: site.radius_m.to_i,
      shape: site.shape, polygon: site.polygon_shape? ? site.polygon&.map { |lat, lng| [lat.to_f, lng.to_f] } : nil
    }
  end

  # Formulario de sede: círculo (pin + borde editable) o polígono (vértices editables).
  def site_picker_map_config(site)
    {
      site: site_geo(site),
      default_center: DEFAULT_CENTER,
      fields: { lat: "site_latitude", lng: "site_longitude", radius: "site_radius_m",
                shape: "site[shape]", polygon: "site_polygon" },
      radius_max: Site::MAX_RADIUS_M,
      polygon_max: Site::POLYGON_POINTS.max
    }
  end

  # Dashboard y listado de sedes. `create_url`: clic en el mapa ofrece "Crear sede aquí".
  def overview_map_config(sites, records = [], create_url: nil)
    {
      sites: sites.map { |site| site_geo(site) },
      points: records.map { |record| record_point(record, popup: true) },
      cluster: true,
      create_url: create_url
    }.compact
  end
```

- [ ] **Paso 5: `admin_helper.rb`.** Agregar el método público:

```ruby
  def geofence_label(site)
    site.polygon_shape? ? "Polígono de #{site.polygon&.size.to_i} puntos" : "Círculo de #{site.radius_m} m"
  end
```

- [ ] **Paso 6: `icons_helper.rb`.** Agregar a `ICONS`:

```ruby
    "circle" => '<circle cx="12" cy="12" r="10"/>',
    "pentagon" => '<path d="M10.83 2.38a2 2 0 0 1 2.34 0l8 5.74a2 2 0 0 1 .73 2.25l-3.04 9.26a2 2 0 0 1-1.9 1.37H7.04a2 2 0 0 1-1.9-1.37L2.1 10.37a2 2 0 0 1 .73-2.25z"/>',
```

- [ ] **Paso 7: `sites/_form.html.erb`.**
  - Reemplazar el bloque `<section class="map-card" …> … </section>`, y el `<div class="coords">` con el párrafo `<p class="muted small" …>` que le sigue, por:

```erb
  <fieldset class="segmented">
    <legend>Forma de la geocerca</legend>
    <label><%= f.radio_button :shape, "circle" %><%= icon("circle", size: 16) %><span>Círculo</span></label>
    <label><%= f.radio_button :shape, "polygon", disabled: !maps_enabled? %><%= icon("pentagon", size: 16) %><span>Polígono</span></label>
    <% unless maps_enabled? %><span class="muted small">El polígono necesita el mapa (GOOGLE_MAPS_API_KEY).</span><% end %>
  </fieldset>
  <%= f.hidden_field :polygon, value: site.polygon_shape? && site.polygon ? site.polygon.to_json : "" %>

  <section class="map-card" aria-labelledby="site-map-title">
    <div class="map-card-head">
      <h3 id="site-map-title"><%= icon("map-pin", size: 18) %>Ubicación y geocerca</h3>
      <% if maps_enabled? %>
        <button type="button" class="btn ghost" data-map-locate="site-map">
          <%= icon("locate-fixed", size: 16) %><span>Usar mi ubicación</span>
        </button>
      <% end %>
    </div>
    <% if maps_enabled? %>
      <div class="map-search" data-map-search="site-map"></div>
    <% end %>
    <%= map_tag("site-picker", site_picker_map_config(site), id: "site-map", height: 420,
                label: "Mapa para ubicar la sede y dibujar su geocerca") %>
    <div class="map-card-foot" data-shape-only="circle" <%= "hidden" if site.polygon_shape? %>>
      <%= icon("alert-circle", size: 16) %>
      <span>Arrastra el pin para mover la sede y el borde del círculo para cambiar el radio. Los campos de abajo se actualizan solos.</span>
    </div>
    <div class="map-card-foot polygon-tools" data-shape-only="polygon" <%= "hidden" unless site.polygon_shape? %>>
      <span data-polygon-info="site-map" aria-live="polite">Haz clic en el mapa para marcar las esquinas del área.</span>
      <span class="muted small">Arrastra un punto para moverlo; clic derecho sobre un punto lo borra.</span>
      <button type="button" class="btn ghost" data-polygon-undo="site-map" disabled><%= icon("rotate-ccw", size: 16) %><span>Deshacer punto</span></button>
      <button type="button" class="btn ghost" data-polygon-clear="site-map" disabled><%= icon("trash", size: 16) %><span>Borrar forma</span></button>
    </div>
  </section>

  <div class="coords">
    <div><%= f.label :latitude, "Latitud" %><%= f.text_field :latitude, placeholder: "-2.1709980", inputmode: "decimal", required: true %></div>
    <div><%= f.label :longitude, "Longitud" %><%= f.text_field :longitude, placeholder: "-79.9223590", inputmode: "decimal", required: true %></div>
    <div data-shape-only="circle" <%= "hidden" if site.polygon_shape? %>><%= f.label :radius_m, "Radio (metros)" %><%= f.number_field :radius_m, min: 1, max: 10000, step: 1 %></div>
  </div>
  <p class="muted small" style="margin:-6px 0 0" data-shape-only="circle" <%= "hidden" if site.polygon_shape? %>>
    Se acepta la marcación dentro del radio; el servidor suma la precisión del GPS del celular (hasta 100 m).
  </p>
  <p class="muted small" style="margin:-6px 0 0" data-shape-only="polygon" <%= "hidden" unless site.polygon_shape? %>>
    Latitud y longitud son el centro del área (se calcula al guardar). Se acepta la marcación dentro del área o a menos de la precisión del GPS de su borde (hasta 100 m).
  </p>
```

  - El `required` del radio pasa a manejarlo el JS (Tarea 6). En `polygon`, el servidor ignora el radio enviado.
  - Los `hidden` condicionales hacen que el formulario se vea bien antes de que cargue el JS y sin key de mapas.

- [ ] **Paso 8: `sites/index.html.erb`.**
  - `overview_map_config(@sites, create_url: new_admin_site_path)`.
  - Encabezado `<th>Radio</th>` → `<th>Geocerca</th>`.
  - Celda `<td><%= site.radius_m %> m</td>` → `<td><%= geofence_label(site) %></td>`.
  - El mapa se muestra también sin sedes, para poder crear la primera: quitar el `if @sites.any?` que envuelve la sección del mapa.

- [ ] **Paso 9: `attendance_records/show.html.erb`.**
  - Línea `<div><dt>Radio de la geocerca</dt><dd><%= @record.site.radius_m %> m</dd></div>` → `<div><dt>Geocerca</dt><dd><%= geofence_label(@record.site) %></dd></div>`.
  - `· radio <%= @record.site.radius_m %> m` → `· <%= geofence_label(@record.site) %>`.

- [ ] **Paso 10: CSS** en `layouts/admin.html.erb`, junto a `.coords`:

```css
      .segmented { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
      .segmented legend { font-weight: 600; margin-bottom: 6px; width: 100%; }
      .segmented label { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 16px; border: 1px solid var(--border-strong); border-radius: 999px; cursor: pointer; background: var(--surface); }
      .segmented label:has(input:checked) { border-color: var(--primary); background: var(--primary-soft, #E0F2FE); color: var(--primary); font-weight: 600; }
      .segmented label:has(input:disabled) { opacity: .5; cursor: not-allowed; }
      .segmented label:has(input:focus-visible) { outline: 3px solid var(--focus, #0369A1); outline-offset: 2px; }
      .segmented input { position: absolute; opacity: 0; pointer-events: none; }
      .polygon-tools .btn { min-height: 36px; }
      [data-shape-only][hidden] { display: none !important; }
```

  Antes de usar `--primary`, `--primary-soft` y `--focus`, comprobar que existan en el `:root` del layout. Si tienen otro nombre, usar el existente.

- [ ] **Paso 11:** correr `sites_test.rb`, `maps_test.rb` y `panel_test.rb`. Esperado: PASS.
- [ ] **Paso 12: commit** `feat(panel): selector de forma y creación de sedes desde el mapa`.

### Tarea 6: panel, JavaScript (dibujar, crear desde el mapa, editor de polígono)

**Archivo:** `app/views/admin/shared/_map_assets.html.erb`.

- [ ] **Paso 1: dibujo por forma.** Después de `function siteCircle(…) { … }`, agregar:

```js
    function toPath(poly) { return (poly || []).map(function (p) { return { lat: p[0], lng: p[1] }; }); }
    function isPolygon(s) { return s.shape === "polygon" && s.polygon && s.polygon.length >= 3; }

    // Geocerca de una sede según su forma. Devuelve sus límites para encuadrar el mapa.
    function siteShape(map, s) {
      if (isPolygon(s)) {
        var poly = new google.maps.Polygon({
          map: map, paths: toPath(s.polygon), clickable: false,
          strokeColor: COLORS.site, strokeOpacity: 0.9, strokeWeight: 2, fillColor: COLORS.site, fillOpacity: 0.1
        });
        var b = new google.maps.LatLngBounds();
        poly.getPath().forEach(function (ll) { b.extend(ll); });
        return b;
      }
      return siteCircle(map, s).getBounds();
    }
    function geofenceTitle(s) {
      return s.name + (isPolygon(s) ? " · geocerca dibujada (" + s.polygon.length + " puntos)" : " · geocerca de " + s.radius + " m");
    }
```

- [ ] **Paso 2:** en `initView`, reemplazar las líneas del `forEach` de sedes:

```js
        var c = siteCircle(map, s);
        bounds.union(c.getBounds());
        marker(map, { lat: s.lat, lng: s.lng }, pin("site", { label: s.name }), s.name + " · geocerca de " + s.radius + " m", { zIndex: 1 });
```

por:

```js
        bounds.union(siteShape(map, s));
        marker(map, { lat: s.lat, lng: s.lng }, pin("site", { label: s.name }), geofenceTitle(s), { zIndex: 1 });
```

- [ ] **Paso 3: "Crear sede aquí".** En `initView`, antes de `function fit()`, agregar:

```js
      if (cfg.create_url) {
        var createInfo = new google.maps.InfoWindow({ maxWidth: 260 });
        var tip = document.createElement("div");
        tip.className = "map-hint";
        tip.textContent = "Haz clic en el mapa para crear una sede en ese punto";
        map.controls[google.maps.ControlPosition.BOTTOM_CENTER].push(tip);
        map.setOptions({ draggableCursor: "crosshair" });
        map.addListener("click", function (e) {
          var p = { lat: e.latLng.lat(), lng: e.latLng.lng() };
          var box = document.createElement("div");
          box.className = "map-popup";
          var coords = document.createElement("div");
          coords.className = "muted";
          coords.textContent = p.lat.toFixed(6) + ", " + p.lng.toFixed(6);
          var a = document.createElement("a");
          a.className = "btn map-popup-link";
          a.href = cfg.create_url + "?lat=" + p.lat.toFixed(7) + "&lng=" + p.lng.toFixed(7);
          a.textContent = "Crear sede aquí";
          box.appendChild(coords);
          box.appendChild(a);
          info.close();
          createInfo.setHeaderContent(popupHeader("Nueva sede"));
          createInfo.setContent(box);
          createInfo.setPosition(p);
          createInfo.open({ map: map, shouldFocus: true });
        });
      }
```

  `initView` centra con `cfg.sites[0]`. Sin sedes y con `create_url`, el centro debe ser Guayaquil. Cambiar la primera línea de `initView` por:

```js
      var first = cfg.sites && cfg.sites[0];
      var map = baseMap(el, cfg, { center: first ? { lat: first.lat, lng: first.lng } : { lat: -2.170998, lng: -79.922359 }, zoom: first ? 15 : 12 });
```

- [ ] **Paso 4: editor de polígono en `initSitePicker`.**
  - Al inicio de la función, después de `var radiusInput = …`:

```js
      var polygonInput = document.getElementById(cfg.fields.polygon);
      var shapeInputs = Array.prototype.slice.call(document.querySelectorAll("input[name='" + cfg.fields.shape + "']"));
      var polyInfo = document.querySelector("[data-polygon-info='" + el.id + "']");
      var undoBtn = document.querySelector("[data-polygon-undo='" + el.id + "']");
      var clearBtn = document.querySelector("[data-polygon-clear='" + el.id + "']");
      var checked = shapeInputs.filter(function (i) { return i.checked; })[0];
      var mode = checked ? checked.value : "circle";
      var polygon = null;
```

  - Reemplazar `map.addListener("click", function (e) { place(latLng(e.latLng), { write: true }); });` por:

```js
      map.addListener("click", function (e) {
        if (mode === "polygon") addVertex(latLng(e.latLng));
        else place(latLng(e.latLng), { write: true });
      });

      function addVertex(pos) {
        var path = ensurePolygon().getPath();
        if (path.getLength() >= cfg.polygon_max) {
          polyInfo.textContent = "Máximo " + cfg.polygon_max + " puntos.";
          return;
        }
        path.push(new google.maps.LatLng(pos.lat, pos.lng));
      }

      function ensurePolygon() {
        if (polygon) return polygon;
        polygon = new google.maps.Polygon({
          map: map, paths: toPath(s.polygon), editable: true, clickable: true,
          strokeColor: COLORS.site, strokeOpacity: 0.9, strokeWeight: 2, fillColor: COLORS.site, fillOpacity: 0.14
        });
        // Clic dentro del área agrega un punto (salvo sobre un vértice o un punto medio).
        polygon.addListener("click", function (e) { if (e.vertex == null && e.edge == null) addVertex(latLng(e.latLng)); });
        // Clic derecho sobre un vértice lo borra.
        polygon.addListener("contextmenu", function (e) { if (e.vertex != null) polygon.getPath().removeAt(e.vertex); });
        var path = polygon.getPath();
        ["insert_at", "remove_at", "set_at"].forEach(function (ev) { path.addListener(ev, syncPolygon); });
        return polygon;
      }

      function syncPolygon() {
        var path = polygon ? polygon.getPath() : null;
        var pts = path ? path.getArray().map(function (ll) { return [+ll.lat().toFixed(7), +ll.lng().toFixed(7)]; }) : [];
        polygonInput.value = pts.length ? JSON.stringify(pts) : "";
        if (undoBtn) undoBtn.disabled = pts.length === 0;
        if (clearBtn) clearBtn.disabled = pts.length === 0;
        if (polyInfo) {
          if (!pts.length) polyInfo.textContent = "Haz clic en el mapa para marcar las esquinas del área.";
          else if (pts.length < 3) polyInfo.textContent = pts.length + (pts.length === 1 ? " punto" : " puntos") + " · faltan " + (3 - pts.length) + " para cerrar el área";
          else {
            var area = google.maps.geometry ? google.maps.geometry.spherical.computeArea(path) : 0;
            polyInfo.textContent = pts.length + " puntos · ~" + Math.round(area).toLocaleString("es-EC") + " m²";
          }
        }
        // Centro aproximado (promedio) solo para mostrar: el servidor guarda el centroide exacto.
        if (mode === "polygon" && pts.length >= 3) {
          writeFields({
            lat: pts.reduce(function (a, p) { return a + p[0]; }, 0) / pts.length,
            lng: pts.reduce(function (a, p) { return a + p[1]; }, 0) / pts.length
          });
        }
        if (mode === "polygon") hint.hidden = pts.length > 0;
      }

      // Al pasar a polígono sin puntos: cuadrado inscrito en el círculo actual.
      function seedSquare() {
        if (!circle || !google.maps.geometry) return;
        var c = circle.getCenter();
        var r = circle.getRadius();
        [45, 135, 225, 315].forEach(function (h) {
          polygon.getPath().push(google.maps.geometry.spherical.computeOffset(c, r, h));
        });
      }

      function fitPolygon() {
        if (!polygon || polygon.getPath().getLength() < 2) return;
        var b = new google.maps.LatLngBounds();
        polygon.getPath().forEach(function (ll) { b.extend(ll); });
        map.fitBounds(b, 48);
      }

      function setMode(next) {
        mode = next;
        var poly = mode === "polygon";
        if (poly) {
          ensurePolygon().setMap(map);
          if (polygon.getPath().getLength() === 0) seedSquare();
          fitPolygon();
        } else if (polygon) {
          polygon.setMap(null);
        }
        if (circle) circle.setMap(poly ? null : map);
        if (pinMarker) pinMarker.map = poly ? null : map;
        if (!poly && !pinMarker) fromFields();
        latInput.readOnly = poly;
        lngInput.readOnly = poly;
        if (radiusInput) radiusInput.required = !poly;
        document.querySelectorAll("[data-shape-only]").forEach(function (node) {
          node.hidden = node.getAttribute("data-shape-only") !== mode;
        });
        hint.textContent = poly ? "Haz clic en el mapa para marcar cada esquina del área"
                                : "Haz clic en el mapa o busca una dirección para ubicar la sede";
        hint.hidden = poly ? (polygon && polygon.getPath().getLength() > 0) : !!pinMarker;
        syncPolygon();
      }

      shapeInputs.forEach(function (input) {
        input.addEventListener("change", function () { if (input.checked) setMode(input.value); });
      });
      if (undoBtn) undoBtn.addEventListener("click", function () {
        if (polygon && polygon.getPath().getLength()) polygon.getPath().pop();
      });
      if (clearBtn) clearBtn.addEventListener("click", function () {
        if (polygon) polygon.getPath().clear();
        syncPolygon();
      });
```

  `fromFields` se declara más abajo como `function fromFields()`. Por *hoisting* se puede usar en `setMode`, pero `setMode` se llama recién al final de la función, cuando todos los listeners ya existen.

  - Buscador y ubicación: en modo polígono solo mueven el mapa. Agregar el helper:

```js
      function goTo(pos) {
        if (mode === "polygon") { map.panTo(pos); if (map.getZoom() < 17) map.setZoom(18); }
        else place(pos, { write: true, fit: true });
      }
```

  y reemplazar las dos llamadas `place(latLng(result.location), { write: true, fit: true });` y `place({ lat: p.coords.latitude, lng: p.coords.longitude }, { write: true, fit: true });` por `goTo(...)` con el mismo argumento de posición.

  - Al final de `initSitePicker`, antes del bloque `var locate = …`, llamar `setMode(mode);`. Ese bloque hace `return` si no hay geolocalización, por eso `setMode` debe ir antes.

  - `pin("site", …)` y la creación del círculo en `place()` no cambian. En modo polígono el pin y el círculo existen pero se ocultan con `setMode`. Para que `place()` no los vuelva a mostrar mientras se está en modo polígono, agregar al final de `place()`:

```js
        if (mode === "polygon") { circle.setMap(null); pinMarker.map = null; }
```

- [ ] **Paso 5: verificación del JS.**
  - Correr la suite de Rails completa. Esperado: PASS, porque el ERB sigue renderizando.
  - Revisar la sintaxis del JS: extraer el primer `<script>` del parcial, reemplazar cada `<%= … %>` por `{}` y pasarlo por `node --check`:

```bash
node -e "const s=require('fs').readFileSync('backend/api/app/views/admin/shared/_map_assets.html.erb','utf8');const js=s.split('<script>')[1].split('</script>')[0].replace(/<%=[\s\S]*?%>/g,'{}');require('fs').writeFileSync(process.argv[1],js)" "$SCRATCH/map_assets.js" && node --check "$SCRATCH/map_assets.js" && echo SINTAXIS_OK
```

  (`$SCRATCH` = carpeta temporal de la sesión.) Esperado: `SINTAXIS_OK`.

- [ ] **Paso 6: commit** `feat(panel): dibujar y editar geocercas poligonales en el mapa`.

### Tarea 7: app móvil, geometría y regla

**Archivos:** crear `frontend/mobile/src/features/location/polygon.ts` y `__tests__/polygon.test.ts`; modificar `geofence.ts`, `__tests__/geofence.test.ts`, `index.ts` y `shared/api/types.ts`.

- [ ] **Paso 1: vectores compartidos.** Crear `__tests__/fixtures.ts`. No es un test: `testMatch` solo toma `*.test.ts`.

```ts
import type { LatLngPair } from '../polygon';

const O: LatLngPair = [-2.170998, -79.922359];
const M = (6_371_008.8 * Math.PI) / 180;

/** [lat, lng] a `x` m al este y `y` m al norte del origen (mismo helper que los tests de Ruby). */
export const at = (x: number, y: number): LatLngPair => [
  O[0] + y / M,
  O[1] + x / (M * Math.cos((O[0] * Math.PI) / 180)),
];
const fromMeters = (pts: readonly (readonly [number, number])[]): LatLngPair[] => pts.map(([x, y]) => at(x, y));

export const SQ = fromMeters([[0, 0], [200, 0], [200, 200], [0, 200]]);
export const L = fromMeters([[0, 0], [200, 0], [200, 100], [100, 100], [100, 200], [0, 200]]);
```

- [ ] **Paso 2: tests que fallan.** `__tests__/polygon.test.ts`:

```ts
import { distanceToPolygonEdgeM, pointInPolygon } from '../polygon';
import { at, L, SQ } from './fixtures';

describe('pointInPolygon', () => {
  it('dentro de los brazos de la L y fuera de su hueco', () => {
    expect(pointInPolygon(L, ...at(50, 150))).toBe(true);
    expect(pointInPolygon(L, ...at(150, 50))).toBe(true);
    expect(pointInPolygon(L, ...at(150, 150))).toBe(false);
    expect(pointInPolygon(SQ, ...at(260, 100))).toBe(false);
  });
});

describe('distanceToPolygonEdgeM', () => {
  it('distancia al lado más cercano', () => {
    expect(distanceToPolygonEdgeM(SQ, ...at(260, 100))).toBeCloseTo(60, 0);
    expect(distanceToPolygonEdgeM(L, ...at(150, 150))).toBeCloseTo(50, 0);
  });
  it('fuera de una esquina mide al vértice', () => {
    expect(distanceToPolygonEdgeM(SQ, ...at(230, 240))).toBeCloseTo(50, 0);
  });
});
```

  En `__tests__/geofence.test.ts`, agregar `import { at, L, SQ } from './fixtures';` a los imports y, al final del archivo:

```ts
describe('checkGeofence con polígono (mismos vectores que Ruby)', () => {
  const poly = (polygon: [number, number][]) => ({
    latitude: polygon[0]![0], longitude: polygon[0]![1], radius_m: 999, shape: 'polygon' as const, polygon,
  });
  it.each([
    ['dentro', SQ, 100, 100, 5, true, 0],
    ['fuera', SQ, 260, 100, 10, false, 60],
    ['fuera, cubierto por el margen', SQ, 260, 100, 60, true, 60],
    ['margen máximo de 100 m', SQ, 350, 100, 1000, false, 150],
    ['hueco de la L', L, 150, 150, 10, false, 50],
    ['hueco de la L, con margen', L, 150, 150, 60, true, 50],
    ['brazo de la L', L, 50, 150, 0, true, 0],
  ] as const)('%s', (_n, shape, x, y, acc, within, outsideBy) => {
    const [lat, lng] = at(x, y);
    const g = checkGeofence(poly([...shape]), lat, lng, acc);
    expect(g.within).toBe(within);
    expect(g.outside_by_m).toBeCloseTo(outsideBy, 0);
  });

  it('sin `shape` (servidor viejo) se trata como círculo', () => {
    const g = checkGeofence({ latitude: site.latitude, longitude: site.longitude, radius_m: 150 }, site.latitude, site.longitude, 0);
    expect(g.within).toBe(true);
    expect(g.outside_by_m).toBe(0);
  });
});
```

- [ ] **Paso 3:** `bunx jest src/features/location`. Esperado: FAIL.

- [ ] **Paso 4: `polygon.ts`.**

```ts
// Geometría de geocercas poligonales sobre un plano local equirectangular en metros.
// Misma lógica que backend/api/app/services/geo_polygon.rb: si cambias una, cambia la otra.

/** Punto en el orden de la API: `[latitud, longitud]`. */
export type LatLngPair = [number, number];

const EARTH_RADIUS_M = 6_371_008.8;
const M_PER_DEG = (EARTH_RADIUS_M * Math.PI) / 180;

function toXY([lat, lng]: LatLngPair, origin: LatLngPair): [number, number] {
  return [(lng - origin[1]) * M_PER_DEG * Math.cos((origin[0] * Math.PI) / 180), (lat - origin[0]) * M_PER_DEG];
}

/** Ray casting con el punto en el origen del plano. */
export function pointInPolygon(polygon: readonly LatLngPair[], lat: number, lng: number): boolean {
  const xy = polygon.map((p) => toXY(p, [lat, lng]));
  let inside = false;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    const [xi, yi] = xy[i]!;
    const [xj, yj] = xy[j]!;
    if (yi > 0 !== yj > 0 && xi + ((0 - yi) * (xj - xi)) / (yj - yi) > 0) inside = !inside;
  }
  return inside;
}

function distanceFromOriginToSegment(a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / len2));
  return Math.hypot(a[0] + t * dx, a[1] + t * dy);
}

/** Distancia en metros del punto al borde más cercano del polígono. */
export function distanceToPolygonEdgeM(polygon: readonly LatLngPair[], lat: number, lng: number): number {
  const xy = polygon.map((p) => toXY(p, [lat, lng]));
  let min = Infinity;
  for (let i = 0, j = xy.length - 1; i < xy.length; j = i++) {
    min = Math.min(min, distanceFromOriginToSegment(xy[j]!, xy[i]!));
  }
  return min;
}
```

- [ ] **Paso 5: `geofence.ts`.**
  - Agregar `import { distanceToPolygonEdgeM, pointInPolygon, type LatLngPair } from './polygon';`.
  - Reemplazar `GeofenceSite`, `GeofenceCheck` y `checkGeofence` por:

```ts
export interface GeofenceSite extends GeoPoint {
  radius_m: number;
  /** Ausente en servidores viejos: se trata como círculo. */
  shape?: 'circle' | 'polygon';
  polygon?: LatLngPair[] | null;
}

export function isPolygonSite(site: GeofenceSite): site is GeofenceSite & { shape: 'polygon'; polygon: LatLngPair[] } {
  return site.shape === 'polygon' && Array.isArray(site.polygon) && site.polygon.length >= 3;
}

export interface GeofenceCheck {
  within: boolean;
  /** Distancia al centro guardado de la sede (centroide si es polígono). */
  distance_m: number;
  /** Círculo: `radius_m + margen`. Polígono: el margen por precisión GPS. */
  allowed_m: number;
  /** Metros fuera del área, sin contar el margen; 0 si está dentro. */
  outside_by_m: number;
}

export function checkGeofence(
  site: GeofenceSite,
  lat: number,
  lng: number,
  accuracy: number | null | undefined,
): GeofenceCheck {
  const distance_m = haversineMeters(site, { latitude: lat, longitude: lng });
  const acc = accuracy !== null && accuracy !== undefined && Number.isFinite(accuracy) ? accuracy : 0;
  const tolerance = Math.min(Math.max(acc, 0), MAX_ACCURACY_TOLERANCE_M);
  if (isPolygonSite(site)) {
    const outside_by_m = pointInPolygon(site.polygon, lat, lng) ? 0 : distanceToPolygonEdgeM(site.polygon, lat, lng);
    return { within: outside_by_m <= tolerance, distance_m, allowed_m: tolerance, outside_by_m };
  }
  const allowed_m = site.radius_m + tolerance;
  return { within: distance_m <= allowed_m, distance_m, allowed_m, outside_by_m: Math.max(distance_m - site.radius_m, 0) };
}
```

  `haversineMeters` sigue usando `EARTH_RADIUS_M = 6_371_000`: no se toca, para no cambiar los tests de círculo.

- [ ] **Paso 6: tipos y barrel.**
  - En `shared/api/types.ts`, interfaz `Site`, después de `radius_m: number;`:

```ts
  /** `circle` (centro + radius_m) o `polygon` (vértices en `polygon`). Ausente en servidores viejos = circle. */
  shape?: 'circle' | 'polygon';
  /** `[[lat, lng], …]` si `shape = polygon`; `null` en círculos. */
  polygon?: [number, number][] | null;
```

  - En `features/location/index.ts`: agregar `isPolygonSite` a la línea `export { checkGeofence } from './geofence';`.

- [ ] **Paso 7:** `bunx tsc --noEmit && bunx expo lint && bunx jest`. Esperado: todo en verde.
- [ ] **Paso 8: commit** `feat(mobile): regla de geocerca para polígonos`.

### Tarea 8: app móvil, mapa y textos

**Archivos:** `features/location/SiteMap.tsx`, `features/attendance/screens/MarkScreen.tsx`, `features/profile/screens/ProfileScreen.tsx`.

- [ ] **Paso 1: `SiteMap.tsx`.**
  - Import: `import MapView, { Circle, Marker, PROVIDER_GOOGLE, Polygon, type Region } from 'react-native-maps';` y `import { boundsOf, checkGeofence, circleRing, isPolygonSite, type GeofenceSite, type LngLatPair } from './geofence';`.
  - En el cuerpo, después de `const accuracy = …`:

```tsx
  const polygon = isPolygonSite(site) ? site.polygon : null;
```

  - En el `useMemo` de `region`, reemplazar `...circleRing(site, site.radius_m, 16),` por:

```tsx
      ...(polygon ? polygon.map(([la, ln]): LngLatPair => [ln, la]) : circleRing(site, site.radius_m, 16)),
```

  y agregar `polygon` a sus dependencias.

  - Reemplazar el `<Circle center={site} …/>` de la geocerca por:

```tsx
          {polygon ? (
            <Polygon
              coordinates={polygon.map(([la, ln]) => ({ latitude: la, longitude: ln }))}
              strokeColor={colors.primary}
              strokeWidth={2}
              fillColor="rgba(3, 105, 161, 0.12)"
            />
          ) : (
            <Circle
              center={site}
              radius={site.radius_m}
              strokeColor={colors.primary}
              strokeWidth={2}
              fillColor="rgba(3, 105, 161, 0.12)"
            />
          )}
```

  - Textos. Reemplazar `const distance = …` por:

```tsx
  const distance = polygon
    ? within
      ? `dentro del área de ${site.name}`
      : `a ${Math.round(geofence.outside_by_m)} m del área de ${site.name}`
    : `a ${Math.round(geofence.distance_m)} m de ${site.name}`;
```

  - `accessibilityLabel`: `` `Mapa. ${statusText}: estás ${distance}.${polygon ? '' : ` El máximo permitido es ${Math.round(geofence.allowed_m)} m.`}` ``.
  - Leyenda de la sede: `` text={polygon ? `${site.name} · área dibujada` : `${site.name} · radio ${Math.round(site.radius_m)} m`} ``.
  - Leyenda del empleado. Debajo de `distance`:

```tsx
  const youText = polygon
    ? within
      ? 'dentro del área'
      : `a ${Math.round(geofence.outside_by_m)} m del área`
    : `a ${Math.round(geofence.distance_m)} m`;
```

    y en el segundo `<Legend>`: `` text={`Tú · ${youText}${accuracy ? ` (±${Math.round(accuracy)} m)` : ''}`} ``.

- [ ] **Paso 2: `MarkScreen.tsx`.**
  - Importar `isPolygonSite` desde `@/features/location` (junto a `checkGeofence`).
  - En `locate`, reemplazar el `warnings.push(…)` de fuera de sede por:

```tsx
          warnings.push(
            isPolygonSite(site)
              ? `Pareces estar fuera del área de tu sede (${site.name}): a unos ${Math.round(g.outside_by_m)} m del borde. Si envías, el servidor podría rechazarla.`
              : `Pareces estar fuera de tu sede (${site.name}): a unos ${Math.round(g.distance_m)} m y el máximo es ${Math.round(g.allowed_m)} m. Si envías, el servidor podría rechazarla.`,
          );
```

  - En `distanceText`:

```tsx
function distanceText(site: Site, fix: GpsFix): string {
  const g = checkGeofence(site, fix.latitude, fix.longitude, fix.accuracy_m);
  if (isPolygonSite(site)) {
    return g.within
      ? `Ubicación confirmada · dentro del área de ${site.name}`
      : `Fuera de tu sede · a ${Math.round(g.outside_by_m)} m del área de ${site.name}`;
  }
  return g.within
    ? `Ubicación confirmada · a ${Math.round(g.distance_m)} m de ${site.name}`
    : `Fuera de tu sede · a ${Math.round(g.distance_m)} m de ${site.name}`;
}
```

- [ ] **Paso 3: `ProfileScreen.tsx`** (línea ~143). Reemplazar `` `${employee.site.name} · marcas dentro de ${employee.site.radius_m} m` `` por:

```tsx
                ? `${employee.site.name} · ${isPolygonSite(employee.site) ? 'marcas dentro del área dibujada' : `marcas dentro de ${employee.site.radius_m} m`}`
```

  e importar `isPolygonSite` desde `@/features/location`.

- [ ] **Paso 4:** `bunx tsc --noEmit && bunx expo lint && bunx jest`. Esperado: en verde.
- [ ] **Paso 5: commit** `feat(mobile): mapa y avisos para sedes con polígono`.

### Tarea 9: verificación final

- [ ] Suite de Rails completa en Docker: 0 fallos.
- [ ] `tsc`, `lint` y `jest` de la app en verde.
- [ ] Aplicar la migración a la base de desarrollo: `docker compose up -d --build api`. El entrypoint corre `db:prepare`; confirmar con `docker compose exec api bin/rails runner 'p Site.column_names'` que aparecen `shape` y `polygon`.
- [ ] Panel en `localhost:3000/admin/sites` (necesita la facturación de Google Maps habilitada para ver el mapa).
  - Probar a mano: clic en el mapa → *Crear sede aquí* → Polígono → dibujar → guardar.
  - Editar la sede, cambiar a Círculo y guardar.
- [ ] Avisar al usuario:
  - La app necesita su build (no hay dependencias nativas nuevas: `Polygon` ya viene en react-native-maps).
  - Para ver el mapa del panel, hay que habilitar la facturación de Google Cloud.
