# Mapas del panel (MapLibre GL JS + OpenFreeMap, sin API key).
#
# El estilo se cambia con MAP_STYLE_URL (MapTiler, Stadia, servidor propio…) sin tocar código.
# Los mapas son solo para mostrar: la geocerca la decide AttendanceVerifier en el servidor.
module MapsHelper
  MAPLIBRE_VERSION = "5.24.1".freeze
  # Integridad (SRI) de los archivos exactos de unpkg para esa versión.
  MAPLIBRE_JS_SRI = "sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL".freeze
  MAPLIBRE_CSS_SRI = "sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK".freeze
  DEFAULT_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty".freeze
  # Centro inicial para una sede nueva sin coordenadas (Guayaquil).
  DEFAULT_CENTER = { lat: -2.170998, lng: -79.922359 }.freeze
  # Tope de puntos en el mapa del día, para que el panel siga fluido.
  OVERVIEW_LIMIT = 500

  STATUS_COLORS = {
    "verified" => "#15803D", "pending" => "#0369A1", "flagged" => "#B45309", "rejected" => "#B91C1C"
  }.freeze
  SITE_COLOR = "#0369A1".freeze

  def map_style_url
    ENV["MAP_STYLE_URL"].presence || DEFAULT_STYLE_URL
  end

  def maplibre_url(file)
    "https://unpkg.com/maplibre-gl@#{MAPLIBRE_VERSION}/dist/#{file}"
  end

  # Contenedor de un mapa. `kind`: site-picker | record | overview (ver admin/shared/_map_assets).
  def map_tag(kind, config, label:, height: 360, id: nil)
    include_map_assets
    tag.div("Cargando mapa…",
            id: id, class: "map", style: "height: #{height.to_i}px", role: "region", "aria-label": label,
            data: { map: kind, map_config: config.merge(style: map_style_url).to_json })
  end

  def map_legend(items)
    tag.ul(class: "map-legend") do
      safe_join(items.map do |text, color|
        tag.li { safe_join([tag.span(class: "swatch", style: "background: #{color}"), tag.span(text)]) }
      end)
    end
  end

  def site_geo(site)
    { name: site.name, lat: site.latitude&.to_f, lng: site.longitude&.to_f, radius: site.radius_m.to_i }
  end

  # Formulario de sede: marcador movible que escribe en los campos de latitud/longitud.
  def site_picker_map_config(site)
    {
      site: site_geo(site),
      default_center: DEFAULT_CENTER,
      fields: { lat: "site_latitude", lng: "site_longitude", radius: "site_radius_m" },
      site_color: SITE_COLOR
    }
  end

  # Detalle de marcación: geocerca de la sede, punto marcado y su precisión GPS.
  def record_map_config(record)
    {
      sites: [site_geo(record.site)],
      points: [record_point(record, popup: false)],
      site_color: SITE_COLOR
    }
  end

  # Dashboard: todas las sedes y las marcaciones de hoy, con color por estado.
  def overview_map_config(sites, records)
    {
      sites: sites.map { |site| site_geo(site) },
      points: records.map { |record| record_point(record, popup: true) },
      site_color: SITE_COLOR
    }
  end

  def status_legend
    map_legend(STATUS_COLORS.map { |status, color| [AdminHelper::STATUS_LABELS.fetch(status, status), color] })
  end

  private

  def include_map_assets
    return if @map_assets_included

    @map_assets_included = true
    content_for :head, render("admin/shared/map_assets")
  end

  def record_point(record, popup:)
    point = {
      lat: record.latitude.to_f, lng: record.longitude.to_f,
      accuracy: record.accuracy_m&.round(1), color: STATUS_COLORS.fetch(record.status, SITE_COLOR)
    }
    return point unless popup

    point.merge(
      title: record.employee.full_name,
      lines: [
        "#{AdminHelper::KIND_LABELS.fetch(record.kind, record.kind)} · #{local_time(record.captured_at, record.time_zone, format: "%H:%M")}",
        AdminHelper::STATUS_LABELS.fetch(record.status, record.status),
        (record.distance_m ? "A #{record.distance_m.round} m de #{record.site.name}" : record.site.name)
      ],
      url: admin_attendance_record_path(record)
    )
  end
end
