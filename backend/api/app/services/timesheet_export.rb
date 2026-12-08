# Columnas del reporte de horas (CSV y Excel).
module TimesheetExport
  HEADERS = [
    "Fecha", "Día", "Código", "Empleado", "Sede", "Horario del día", "Entrada", "Salida a almuerzo", "Regreso de almuerzo",
    "Salida", "Horas trabajadas", "Minutos trabajados", "Atraso (min)", "Almuerzo excedido (min)",
    "Salida anticipada (min)", "Estado", "Novedad"
  ].freeze

  module_function

  def row(day)
    tz = day.employee.site.time_zone
    [
      day.date.iso8601,
      WorkSchedule::DAY_NAMES[day.date.wday],
      day.employee.code,
      day.employee.full_name,
      day.employee.site.name,
      day.schedule_label,
      hhmm(day.check_in, tz),
      hhmm(day.lunch_out, tz),
      hhmm(day.lunch_in, tz),
      hhmm(day.check_out, tz),
      day.worked_min && format("%d:%02d", *day.worked_min.divmod(60)),
      day.worked_min,
      day.late_min,
      day.lunch_exceeded_min,
      day.early_leave_min,
      Timesheet::STATUS_LABELS.fetch(day.status, day.status),
      day.note
    ]
  end

  def hhmm(record, tz)
    record&.captured_at&.in_time_zone(tz)&.strftime("%H:%M")
  end
end
