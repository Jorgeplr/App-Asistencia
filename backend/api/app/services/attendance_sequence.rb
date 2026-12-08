# Orden de las marcas de un día: entrada → (salida a almuerzo → regreso) → salida → entrada…
# La app repite esta regla para las marcas en cola (frontend/mobile/src/features/attendance/offline/nextKind.ts).
module AttendanceSequence
  module_function

  # `last_kind`: última marca válida de hoy (nil si no hay). `lunch_pending`: hoy hay almuerzo y aún no salió a almorzar.
  def next_kind(last_kind, lunch_pending:)
    case last_kind.to_s
    when "check_in" then lunch_pending ? "lunch_out" : "check_out"
    when "lunch_out" then "lunch_in"
    when "lunch_in" then "check_out"
    else "check_in"
    end
  end
end
