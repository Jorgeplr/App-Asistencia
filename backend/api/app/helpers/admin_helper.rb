module AdminHelper
  include Pagy::Frontend

  STATUS_LABELS = AttendanceExport::STATUS_LABELS
  KIND_LABELS = AttendanceExport::KIND_LABELS
  FACE_STATUS_LABELS = {
    "none" => "Sin registrar", "pending" => "Por aprobar", "approved" => "Aprobado", "rejected" => "Rechazado"
  }.freeze
  TEMPLATE_STATUS_LABELS = { "pending" => "Por aprobar", "approved" => "Aprobada", "rejected" => "Rechazada" }.freeze
  POSE_LABELS = { "front" => "Frente", "left" => "Perfil izquierdo", "right" => "Perfil derecho" }.freeze
  QUALITY_ISSUE_LABELS = {
    "blurry" => "Borrosa", "too_dark" => "Muy oscura", "too_bright" => "Demasiada luz", "face_too_small" => "Rostro lejano"
  }.freeze
  REASON_LABELS = {
    "mocked_location" => "Ubicación simulada",
    "liveness_failed" => "Prueba de vida fallida",
    "biometric_failed" => "Huella no verificada",
    "outside_geofence" => "Fuera de la geocerca",
    "no_face" => "Sin rostro",
    "multiple_faces" => "Varios rostros",
    "image_too_large" => "Imagen muy grande",
    "unsupported_image" => "Imagen no soportada",
    "spoof_detected" => "Suplantación detectada",
    "face_mismatch" => "Rostro no coincide",
    "clock_drift" => "Hora del teléfono desfasada",
    "offline_too_old" => "Offline demasiado antigua",
    "accuracy_low" => "GPS poco preciso"
  }.freeze

  VERIFICATION_LABELS = AttendanceExport::VERIFICATION_LABELS
  BIOMETRIC_TYPE_LABELS = {
    "fingerprint" => "Huella dactilar", "face" => "Desbloqueo facial del celular", "iris" => "Iris"
  }.freeze

  # true si el servidor marca con reconocimiento facial (ATTENDANCE_METHOD=face).
  def face_mode?
    AttendanceMethod.face?
  end

  def brand_icon_name
    face_mode? ? "scan-face" : "fingerprint"
  end

  # Celda "Verificación" del listado: método + resultado clave.
  def verification_summary(record)
    if record.manual?
      safe_join([icon("user-check", size: 16), tag.span("Manual · #{record.created_by&.email || 'RRHH'}")], " ")
    elsif record.fingerprint_verification?
      label = record.biometric_passed? ? "Huella confirmada" : "Huella no confirmada"
      safe_join([icon("fingerprint", size: 16), tag.span(label)], " ")
    else
      safe_join([icon("scan-face", size: 16), tag.span("Rostro #{score(record.match_score)}")], " ")
    end
  end

  # Siguiente código libre con el patrón EMP###, como sugerencia para un empleado nuevo.
  def suggested_employee_code
    last = Employee.where("code LIKE 'EMP%'").pluck(:code).filter_map { |code| code[/\AEMP(\d+)\z/, 1]&.to_i }.max
    format("EMP%03d", last.to_i + 1)
  end

  # Error de un campo, debajo del input. El input lo referencia con aria-describedby.
  def field_error(record, attribute)
    messages = record.errors.full_messages_for(attribute)
    return if messages.empty?

    tag.p(safe_join([icon("alert-circle", size: 14), tag.span(messages.to_sentence)]),
          class: "field-error", id: field_error_id(record, attribute))
  end

  def field_error_id(record, attribute)
    "#{record.model_name.param_key}_#{attribute}_error"
  end

  # Atributos ARIA del input: inválido + descrito por su ayuda y su error (si los hay).
  def field_aria(record, attribute, hint: nil)
    ids = [hint, (field_error_id(record, attribute) if record.errors[attribute].any?)].compact
    { "aria-invalid": (record.errors[attribute].any? || nil), "aria-describedby": ids.join(" ").presence }.compact
  end

  def required_mark
    tag.abbr("*", class: "req", title: "obligatorio")
  end

  def initials_for(*names)
    names.filter_map { |n| n.to_s.strip[0] }.join.upcase.presence || "?"
  end

  def geofence_label(site)
    site.polygon_shape? ? "Polígono de #{site.polygon&.size.to_i} puntos" : "Círculo de #{site.radius_m} m"
  end

  PUNCTUALITY_LABELS = AttendanceExport::PUNCTUALITY_LABELS
  PUNCTUALITY_ICONS = {
    "on_time" => "check", "late" => "clock", "early_leave" => "log-out", "lunch_exceeded" => "utensils", "unscheduled" => "calendar-clock"
  }.freeze

  # "Atraso 12 min", "A tiempo"… con icono; "—" si el empleado no tenía horario.
  def punctuality_tag(record)
    return tag.span("—", class: "muted") if record.punctuality.blank?

    label = PUNCTUALITY_LABELS.fetch(record.punctuality, record.punctuality)
    label = "#{label} #{record.punctuality_min} min" if record.punctuality_min.to_i.positive?
    tag.span(safe_join([icon(PUNCTUALITY_ICONS.fetch(record.punctuality, "clock"), size: 14), label]),
             class: "tag #{record.punctuality}", title: punctuality_title(record))
  end

  def punctuality_title(record)
    record.scheduled_at ? "Programado: #{local_time(record.scheduled_at, record.time_zone, format: '%H:%M')}" : nil
  end

  # 125 -> "2 h 05 min"
  def duration_label(minutes)
    return "—" if minutes.nil?

    hours, mins = minutes.to_i.divmod(60)
    hours.positive? ? format("%d h %02d min", hours, mins) : "#{mins} min"
  end

  def status_tag(status)
    tag.span(STATUS_LABELS.fetch(status.to_s, status.to_s), class: "tag #{status}")
  end

  def face_status_tag(status)
    tag.span(FACE_STATUS_LABELS.fetch(status.to_s, status.to_s), class: "tag face-#{status}")
  end

  def template_status_tag(status)
    css = { "pending" => "face-pending", "approved" => "face-approved", "rejected" => "face-rejected" }[status.to_s]
    tag.span(TEMPLATE_STATUS_LABELS.fetch(status.to_s, status.to_s), class: "tag #{css}")
  end

  def pose_label(pose)
    POSE_LABELS.fetch(pose.to_s, pose.to_s)
  end

  def quality_issues(template)
    Array(template.quality&.dig("issues")).map { |i| QUALITY_ISSUE_LABELS.fetch(i, i) }
  end

  # 0.916 -> "92 %"
  def percent(value)
    value.nil? ? "—" : "#{(value.to_f * 100).round} %"
  end

  # Riesgo de suplantación según el umbral configurado (FACE_SPOOF_THRESHOLD).
  def spoof_risk(value)
    return "Sin evaluar" if value.nil?

    threshold = ENV.fetch("FACE_SPOOF_THRESHOLD", "0.5").to_f
    if value >= threshold then "Alto"
    elsif value >= threshold / 2 then "Medio"
    else "Bajo"
    end
  end

  def pending_enrollments_count
    @pending_enrollments_count ||= Employee.face_pending.count
  end

  # Enlace de navegación con icono, estado activo (aria-current) y contador opcional.
  def nav_link(label, path, icon_name, controllers:, badge: nil)
    active = Array(controllers).include?(controller_name)
    link_to path, class: ["nav-link", ("active" if active)].compact.join(" "), "aria-current": (active ? "page" : nil) do
      safe_join([
        icon(icon_name, size: 18),
        tag.span(label),
        (tag.span(badge, class: "nav-badge", "aria-label": "#{badge} por revisar") if badge.to_i.positive?)
      ].compact)
    end
  end

  ABSENCE_KIND_LABELS = Absence::KIND_LABELS

  # Selector de empleados del panel: "Pérez Ana (EMP001)".
  def employee_options(selected = nil)
    options_for_select(Employee.order(:last_name, :first_name).map { |e| ["#{e.full_name} (#{e.code})", e.id] }, selected)
  end

  # "08/12/2026" o "08/12/2026 al 10/12/2026 (3 días)".
  def absence_range_label(absence)
    from = l(absence.starts_on, format: "%d/%m/%Y")
    return from if absence.starts_on == absence.ends_on

    "#{from} al #{l(absence.ends_on, format: '%d/%m/%Y')} (#{absence.days_count} días)"
  end

  def kind_label(kind)
    KIND_LABELS.fetch(kind.to_s, kind.to_s)
  end

  def reason_label(reason)
    return "—" if reason.blank?

    REASON_LABELS.fetch(reason, reason)
  end

  # Zonas IANA de Rails más la de la sede. Rails no lista America/Guayaquil (mapea "Quito" a
  # America/Lima): sin esto, guardar el formulario cambiaba la zona de la sede sin avisar.
  def timezone_options(current = nil)
    (ActiveSupport::TimeZone.all.map { |zone| zone.tzinfo.name } + ["America/Guayaquil", current])
      .compact_blank.uniq.sort
  end

  def local_time(time, zone = nil, format: "%d/%m/%Y %H:%M")
    return "—" if time.nil?

    time.in_time_zone(zone || Time.zone).strftime(format)
  end

  def score(value)
    value.nil? ? "—" : format("%.3f", value)
  end

  def yes_no(value)
    return "—" if value.nil?

    value ? "Sí" : "No"
  end
end
