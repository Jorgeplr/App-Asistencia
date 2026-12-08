# Ausencias, feriados, historial de horarios y marcación manual

Fecha: 2026-12-08 · Estado: aprobado ("hazlo") · Continúa [horarios](2026-12-08-horarios-design.md)

## Objetivo

Que el reporte de horas no marque faltas falsas y que RRHH pueda corregir lo que pasó de verdad:

1. **Ausencias justificadas**: vacaciones, permisos médicos y personales por rango de fechas.
2. **Feriados**: nacionales (todas las sedes) o locales (una sede).
3. **Historial de horarios**: cada empleado tiene sus horarios con fecha "vigente desde".
4. **Marcación manual**: RRHH registra una marca olvidada, con motivo y autor.

Fuera de alcance: permisos por horas (solo días completos), saldo de vacaciones, carga automática de feriados
(Ecuador traslada feriados por decreto cada año), aprobación de ausencias por el empleado desde la app.

## Modelo de datos

- `absences`: `employee_id`, `kind` (`vacation` Vacaciones, `medical` Permiso médico, `personal` Permiso personal,
  `other` Otro), `starts_on`, `ends_on` (inclusive), `reason` (obligatorio si `other`), `created_by_id` (admin),
  documento adjunto opcional (PDF, JPG o PNG, máx. 5 MB, servido solo a administradores). Sin solapes por empleado;
  máximo 366 días.
- `holidays`: `date`, `name`, `site_id` (nulo = todas las sedes). Único por fecha y alcance.
- `schedule_assignments`: `employee_id`, `work_schedule_id` (nulo = "Sin horario" desde esa fecha),
  `effective_from` (nulo = desde siempre). `employees.work_schedule_id` queda como el último horario asignado.
  - Al cambiar el horario de un empleado se guarda una fila con "vigente desde" (por defecto hoy; vacío = reemplaza
    todo el historial). Las filas con fecha igual o posterior se reemplazan.
  - La primera asignación de un empleado rige desde siempre. La migración crea esa fila para quienes ya tienen horario.
  - Un horario usado en algún historial no se puede borrar.
- `attendance_records`: `verification_method` acepta `manual`; columnas nuevas `manual_reason` y `created_by_id`.

## Reglas

| Tema | Regla |
|---|---|
| Horario de un día | El de la asignación vigente esa fecha (`Employee#work_schedule_on`). |
| Feriado | Día no laborable para las sedes que alcanza. Una marca ese día queda `unscheduled`. |
| Ausencia | No cambia la puntualidad de marcas que existan ese día. |
| Marca manual | Se guarda `verified`, revisada por quien la crea, con puntualidad calculada. Recalcula la puntualidad de las marcas posteriores del mismo día (p. ej. el regreso de almuerzo). Solo las manuales se pueden eliminar. |

## Reporte de horas

Día laborable (según el horario vigente) sin marcas:

1. feriado → `Feriado`;
2. ausencia → `Justificada` (con el tipo);
3. terminado → `Falta`.

Con marcas en feriado: `Fuera de horario` y la novedad "Trabajó en feriado". El resumen agrega "Justificadas". CSV y
Excel agregan la columna "Novedad". En faltas e incompletos, accesos directos a "Justificar" y "Agregar marca".

## Panel

- Menú **Ausencias**: listado con filtros (empleado, tipo, fechas), formulario y documento.
- **Feriados**: pestaña junto a Horarios; listado por año, alta, edición y borrado.
- **Marcaciones**: "Registrar marcación manual" (empleado, tipo, fecha, hora, motivo). El detalle muestra autor y
  motivo; el listado la etiqueta como manual.
- **Ficha del empleado**: historial de horarios, ausencias recientes y accesos a registrar ausencia o marca.
- **Formulario del empleado**: "Vigente desde" al cambiar el horario.

## API y app

- `GET /api/v1/me`: `schedule` usa el horario vigente hoy; `schedule.today` es `null` en feriado; nuevo `today_off`
  (`null` o `{ reason: "holiday" | "absence", label }`).
- Las marcaciones pueden traer `verification_method: "manual"`.
- App: la píldora de inicio muestra el feriado o la ausencia; historial y resultado indican "Registrada por RRHH".
