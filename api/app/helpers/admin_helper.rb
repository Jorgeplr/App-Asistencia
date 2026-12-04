module AdminHelper
  include Pagy::Frontend

  STATUS_LABELS = AttendanceExport::STATUS_LABELS
  KIND_LABELS = AttendanceExport::KIND_LABELS
  FACE_STATUS_LABELS = {
    "none" => "Sin enrolar", "pending" => "Pendiente", "approved" => "Aprobado", "rejected" => "Rechazado"
  }.freeze
  REASON_LABELS = {
    "mocked_location" => "Ubicación simulada",
    "liveness_failed" => "Prueba de vida fallida",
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

  def status_tag(status)
    tag.span(STATUS_LABELS.fetch(status.to_s, status.to_s), class: "tag #{status}")
  end

  def face_status_tag(status)
    tag.span(FACE_STATUS_LABELS.fetch(status.to_s, status.to_s), class: "tag face-#{status}")
  end

  def kind_label(kind)
    KIND_LABELS.fetch(kind.to_s, kind.to_s)
  end

  def reason_label(reason)
    return "—" if reason.blank?

    REASON_LABELS.fetch(reason, reason)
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
