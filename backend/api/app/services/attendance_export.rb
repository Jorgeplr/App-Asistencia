# Columnas compartidas por la exportación CSV y XLSX del panel.
module AttendanceExport
  HEADERS = [
    "ID", "Código", "Empleado", "Sede", "Tipo", "Estado", "Motivo",
    "Capturada", "Hora programada", "Puntualidad", "Minutos", "Recibida", "Latitud", "Longitud", "Precisión (m)", "Distancia (m)",
    "Dentro de geocerca", "Verificación", "Huella confirmada", "Similitud", "Spoof", "Offline", "Ubicación simulada",
    "Revisado por", "Revisado el", "Motivo manual"
  ].freeze

  VERIFICATION_LABELS = { "fingerprint" => "Huella", "face" => "Rostro", "manual" => "Manual (RRHH)" }.freeze
  KIND_LABELS = {
    "check_in" => "Entrada", "lunch_out" => "Salida a almuerzo", "lunch_in" => "Regreso de almuerzo", "check_out" => "Salida"
  }.freeze
  PUNCTUALITY_LABELS = {
    "on_time" => "A tiempo", "late" => "Atraso", "early_leave" => "Salida anticipada",
    "lunch_exceeded" => "Almuerzo excedido", "unscheduled" => "Fuera de horario"
  }.freeze
  STATUS_LABELS = {
    "pending" => "Pendiente", "verified" => "Verificada", "rejected" => "Rechazada", "flagged" => "Observada"
  }.freeze

  module_function

  def row(record)
    tz = record.time_zone
    [
      record.id,
      record.employee.code,
      record.employee.full_name,
      record.site.name,
      KIND_LABELS.fetch(record.kind, record.kind),
      STATUS_LABELS.fetch(record.status, record.status),
      record.rejection_reason,
      format_time(record.captured_at, tz),
      format_time(record.scheduled_at, tz),
      PUNCTUALITY_LABELS[record.punctuality],
      record.punctuality_min,
      format_time(record.received_at, tz),
      record.latitude&.to_f,
      record.longitude&.to_f,
      record.accuracy_m&.round(1),
      record.distance_m&.round(1),
      yes_no(record.within_geofence),
      VERIFICATION_LABELS.fetch(record.verification_method, record.verification_method),
      (yes_no(record.biometric_passed?) if record.fingerprint_verification?),
      record.match_score&.round(3),
      record.spoof_score&.round(3),
      yes_no(record.offline),
      yes_no(record.mocked_location),
      record.reviewed_by&.email,
      format_time(record.reviewed_at, tz),
      record.manual_reason
    ]
  end

  def format_time(time, tz)
    time&.in_time_zone(tz)&.strftime("%Y-%m-%d %H:%M:%S")
  end

  def yes_no(value)
    return nil if value.nil?

    value ? "Sí" : "No"
  end
end
