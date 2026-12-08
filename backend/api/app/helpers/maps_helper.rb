# Mapas del panel con Leaflet y teselas de OpenStreetMap: gratis y sin API key.
#
# Configuración opcional (.env):
#   MAP_TILE_URL          plantilla de teselas raster {z}/{x}/{y}. Vacío = OpenStreetMap estándar.
#   MAP_TILE_ATTRIBUTION  atribución HTML de esas teselas (obligatoria por licencia; se muestra en el mapa).
# El buscador de direcciones usa Nominatim (geocodificador de OpenStreetMap): una búsqueda por clic.
#
# Los mapas son solo para mostrar: la geocerca la decide AttendanceVerifier en el servidor.
module MapsHelper
  LEAFLET_VERSION = "1.9.4".freeze
  MARKERCLUSTER_VERSION = "1.5.3".freeze
  # Integridad (SRI) de los archivos exactos de unpkg para esas versiones.
  LEAFLET_JS_SRI = "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH".freeze
  LEAFLET_CSS_SRI = "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H".freeze
  MARKERCLUSTER_JS_SRI = "sha384-eXVCORTRlv4FUUgS/xmOyr66XBVraen8ATNLMESp92FKXLAMiKkerixTiBvXriZr".freeze
  MARKERCLUSTER_CSS_SRI = "sha384-pmjIAcz2bAn0xukfxADbZIb3t8oRT9Sv0rvO+BR5Csr6Dhqq+nZs59P0pPKQJkEV".freeze

  DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png".freeze
  DEFAULT_TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'.freeze
  GEOCODER_URL = "https://nominatim.openstreetmap.org/search".freeze
  # Centro inicial para una sede nueva sin coordenadas (Guayaquil).
  DEFAULT_CENTER = { lat: -2.170998, lng: -79.922359 }.freeze
  # Tope de puntos en el mapa del día, para que el panel siga fluido.
  OVERVIEW_LIMIT = 500

  STATUS_COLORS = {
    "verified" => "#15803D", "pending" => "#0369A1", "flagged" => "#B45309", "rejected" => "#B91C1C"
  }.freeze
  # El estado nunca se comunica solo con color: cada uno lleva su icono.
  STATUS_GLYPHS = {
    "verified" => "check", "pending" => "clock", "flagged" => "alert-triangle", "rejected" => "x"
  }.freeze
  SITE_COLOR = "#0369A1".freeze

  def map_tiles
    {
      url: ENV["MAP_TILE_URL"].presence || DEFAULT_TILE_URL,
      attribution: ENV["MAP_TILE_ATTRIBUTION"].presence || DEFAULT_TILE_ATTRIBUTION
    }
  end

  def leaflet_url(file)
    "https://unpkg.com/leaflet@#{LEAFLET_VERSION}/dist/#{file}"
  end

  def markercluster_url(file)
    "https://unpkg.com/leaflet.markercluster@#{MARKERCLUSTER_VERSION}/dist/#{file}"
  end

  # Contenedor de un mapa. `kind`: site-picker | record | overview (ver admin/shared/_map_assets).
  def map_tag(kind, config, label:, height: 380, id: nil)
    include_map_assets
    placeholder = safe_join([tag.span(class: "map-spinner", "aria-hidden": true), tag.span("Cargando mapa…")])
    tag.div(placeholder,
            id: id, class: "map", style: "height: #{height.to_i}px", role: "region", "aria-label": label,
            data: { map: kind, map_config: config.merge(tiles: map_tiles).to_json })
  end

  def status_counts_for(records)
    counts = STATUS_COLORS.keys.index_with(0)
    records.each { |record| counts[record.status] += 1 if counts.key?(record.status) }
    counts
  end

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
      polygon_max: Site::POLYGON_POINTS.max,
      geocoder_url: GEOCODER_URL
    }
  end

  # Detalle de marcación: geocerca de la sede, punto marcado, precisión GPS y la línea entre ambos.
  def record_map_config(record)
    { sites: [site_geo(record.site)], points: [record_point(record, popup: false)], link_line: true }
  end

  # Dashboard y listado de sedes: todas las sedes y (opcional) las marcaciones de hoy.
  # `create_url`: clic en el mapa ofrece "Crear sede aquí".
  def overview_map_config(sites, records = [], create_url: nil)
    {
      sites: sites.map { |site| site_geo(site) },
      points: records.map { |record| record_point(record, popup: true) },
      cluster: true,
      create_url: create_url
    }.compact
  end

  private

  def include_map_assets
    return if @map_assets_included

    @map_assets_included = true
    content_for :head, render("admin/shared/map_assets")
  end

  def record_point(record, popup:)
    point = {
      lat: record.latitude.to_f, lng: record.longitude.to_f, accuracy: record.accuracy_m&.round(1),
      status: record.status, label: AdminHelper::STATUS_LABELS.fetch(record.status, record.status)
    }
    return point unless popup

    point.merge(
      title: record.employee.full_name,
      subtitle: "#{AdminHelper::KIND_LABELS.fetch(record.kind, record.kind)} · " \
                "#{local_time(record.captured_at, record.time_zone, format: '%H:%M')}",
      detail: (record.distance_m ? "A #{record.distance_m.round} m de #{record.site.name}" : record.site.name),
      url: admin_attendance_record_path(record)
    )
  end
end
