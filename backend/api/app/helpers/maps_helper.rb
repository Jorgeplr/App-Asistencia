# Mapas del panel con Google Maps JavaScript API.
#
# Configuración (.env, nunca en git):
#   GOOGLE_MAPS_API_KEY  key restringida por referrer HTTP al dominio del panel, con
#                        Maps JavaScript API y Places API (New) habilitadas.
#   GOOGLE_MAPS_MAP_ID   Map ID para marcadores avanzados. Vacío = DEMO_MAP_ID (solo pruebas).
#
# Los mapas son solo para mostrar: la geocerca la decide AttendanceVerifier en el servidor.
module MapsHelper
  DEMO_MAP_ID = "DEMO_MAP_ID".freeze
  MARKERCLUSTERER_VERSION = "2.6.2".freeze
  # Integridad (SRI) del archivo exacto de unpkg para esa versión.
  MARKERCLUSTERER_SRI = "sha384-EVwzhfwoZgEjEQ2ffmvGXq5cOevVMtRZTog22siWEV3jCmD0BahdPQHx8y/VIhbi".freeze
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

  def google_maps_api_key
    ENV["GOOGLE_MAPS_API_KEY"].presence
  end

  def google_maps_map_id
    ENV["GOOGLE_MAPS_MAP_ID"].presence || DEMO_MAP_ID
  end

  def maps_enabled?
    google_maps_api_key.present?
  end

  def google_maps_script_url
    params = {
      key: google_maps_api_key, v: "weekly", libraries: "marker,places,geometry",
      language: "es", region: "EC", loading: "async", callback: "AdminMaps.boot"
    }
    "https://maps.googleapis.com/maps/api/js?#{params.to_query}"
  end

  def markerclusterer_url
    "https://unpkg.com/@googlemaps/markerclusterer@#{MARKERCLUSTERER_VERSION}/dist/index.min.js"
  end

  # Contenedor de un mapa. `kind`: site-picker | record | overview (ver admin/shared/_map_assets).
  # Sin key configurada se muestra un aviso en lugar del mapa.
  def map_tag(kind, config, label:, height: 380, id: nil)
    include_map_assets if maps_enabled?
    placeholder = if maps_enabled?
      safe_join([tag.span(class: "map-spinner", "aria-hidden": true), tag.span("Cargando mapa…")])
    else
      safe_join([icon("map", size: 22), tag.span("Mapa no disponible: falta configurar GOOGLE_MAPS_API_KEY.")])
    end
    tag.div(placeholder,
            id: id, class: token_list("map", "map-off" => !maps_enabled?), style: "height: #{height.to_i}px",
            role: "region", "aria-label": label,
            data: { map: kind, map_config: config.merge(map_id: google_maps_map_id).to_json })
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
      polygon_max: Site::POLYGON_POINTS.max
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
