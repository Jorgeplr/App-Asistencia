# Horarios de trabajo: entrada, almuerzo y salida

Fecha: 2026-12-08 · Estado: aprobado

## Objetivo

RRHH define horarios con nombre y los asigna a los empleados. Con eso:

- cada marcación queda calificada (a tiempo, atraso, salida anticipada, almuerzo excedido);
- el panel tiene un reporte de horas por empleado y día, exportable;
- la app muestra el horario del día y propone la siguiente marca (entrada → almuerzo → regreso → salida).

Fuera de alcance: turnos que cruzan la medianoche, bloquear marcas fuera de horario, horas extra.

## Decisiones

| Tema | Decisión |
|---|---|
| Almuerzo | El empleado marca **salida a almuerzo** y **regreso de almuerzo** (tipos nuevos `lunch_out`, `lunch_in`). |
| Asignación | Horarios con nombre (`work_schedules`); cada empleado tiene uno o ninguno. Sin horario = solo entrada/salida, sin cálculo. |
| Días | Cada día de la semana tiene su propia entrada, salida y almuerzo opcional; un día sin fila es libre. |
| Zona horaria | La de la sede del empleado. |
| Tolerancia | Minutos por horario (por defecto 5). Aplica a la entrada y al regreso de almuerzo; la salida anticipada cuenta desde el primer minuto. |
| Cálculo | Se guarda en la marcación al recibirla (instantánea): cambiar un horario no altera marcas pasadas. |
| Estado vs. puntualidad | Independientes: la puntualidad no rechaza ni observa una marcación. |

## Modelo de datos

- `work_schedules`: `name` (único), `tolerance_min` (0–120, por defecto 5).
- `work_schedule_days`: `work_schedule_id`, `wday` (0 = domingo … 6 = sábado, como Ruby), `start_min`, `end_min`,
  `lunch_start_min`, `lunch_end_min` (minutos desde medianoche; almuerzo opcional, ambos o ninguno).
  Único por (`work_schedule_id`, `wday`). Reglas: `start < end`; si hay almuerzo, `start < lunch_start < lunch_end < end`.
- `employees.work_schedule_id` (opcional). Un horario con empleados no se puede borrar.
- `attendance_records`: `kind` acepta `lunch_out` y `lunch_in`; columnas nuevas `punctuality` (texto, nulo si el empleado
  no tenía horario), `punctuality_min` (entero) y `scheduled_at` (hora programada).

## Puntualidad (`PunctualityEvaluator`)

Se calcula al crear la marcación con la hora capturada en la zona de la sede y el día de la semana local.

| Marca | Hora programada | Resultado |
|---|---|---|
| Día libre (cualquier marca) | — | `unscheduled` |
| `check_in` | entrada | `late` con los minutos completos de atraso si pasan la tolerancia; si no, `on_time` |
| `lunch_out` | inicio del almuerzo | `on_time` (informativa); `unscheduled` si ese día no tiene almuerzo |
| `lunch_in` | salida a almuerzo del día + duración permitida (o fin del almuerzo si no marcó la salida) | `lunch_exceeded` con los minutos de más si pasan la tolerancia; si no, `on_time` |
| `check_out` | salida | `early_leave` con los minutos que faltaban; si no, `on_time` |

Minutos = segundos / 60 redondeado hacia abajo. Sin horario: `punctuality`, `punctuality_min` y `scheduled_at` quedan nulos.

## Siguiente marca

Con las marcas no rechazadas de hoy (zona de la sede):

- ninguna → `check_in`
- `check_in` → `lunch_out` si hoy hay almuerzo y aún no salió a almorzar; si no, `check_out`
- `lunch_out` → `lunch_in`
- `lunch_in` → `check_out`
- `check_out` → `check_in`

La app repite la misma regla con las marcas en cola (offline) usando `schedule.today` y `lunch_done_today` de `/me`.

## API

- `GET /api/v1/me` agrega `schedule` (`null` o `{ name, tolerance_min, today }`, con `today` `null` si hoy es libre o
  `{ start, end, lunch_start, lunch_end }` en `HH:MM`) y `lunch_done_today`.
- `kind` acepta `lunch_out` y `lunch_in` en `POST /api/v1/attendance`.
- Las marcaciones incluyen `punctuality`, `punctuality_min` y `scheduled_at`.

## Panel

- Menú **Horarios**: listado (resumen por días, tolerancia, empleados) y formulario con los 7 días (laborable, entrada,
  salida, almuerzo) y un botón para copiar el lunes al resto de días hábiles.
- Ficha del empleado: selector de horario en "Asignación".
- Marcaciones: filtro y etiquetas de los tipos nuevos, columna de puntualidad y columnas en CSV/Excel.
- **Reporte de horas** (`/admin/timesheets`): filtros por fechas (máx. 62 días; por defecto la semana actual), sede y
  empleado. Resumen por empleado (días trabajados, horas, atrasos, faltas) y detalle por día: entrada, almuerzo, regreso,
  salida, horas trabajadas, atraso, almuerzo excedido, salida anticipada y estado (`Completo`, `Incompleto`, `Falta`,
  `Fuera de horario`). Exporta CSV y Excel.
  - Horas = última salida − primera entrada − (regreso − salida a almuerzo).
  - Falta = día laborable ya terminado sin ninguna marca. Las marcas rechazadas no cuentan.

## App

- Inicio: "Hoy: 08:00–17:00 · Almuerzo 13:00–14:00" (o "Hoy es día libre"), botón con la siguiente marca y enlace
  "Otra marcación" para elegir el tipo a mano.
- Resultado e historial: tipos nuevos con su icono y la puntualidad cuando el servidor la devuelve.

## Pruebas

Modelo de horario, evaluador (zona horaria, tolerancia, día libre, almuerzo), siguiente marca, reporte (horas, faltas,
incompletos), controladores del panel, `/me` y `POST /attendance`; en la app, la regla de siguiente marca con cola.
