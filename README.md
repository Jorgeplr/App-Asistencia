# Asistencia — registro de personal con huella

Cada empleado marca entrada y salida desde su propio celular y confirma su identidad con la **huella** del teléfono. Además se revisa:

- **Geocerca:** la ubicación GPS tiene que estar dentro del radio de la sede. Si la ubicación es simulada, se rechaza.
- **Dispositivo vinculado:** cada empleado puede marcar solo desde un celular. RRHH lo puede restablecer.
- **Modo offline:** sin internet, la marcación se guarda en una cola y se envía al volver la red.

La huella la valida el propio celular (biometría fuerte, sin alternativa de PIN): nunca se envía ni se guarda en el servidor. Por eso el servidor solo sabe que *alguien con una huella registrada en ese celular* confirmó la marcación; registra únicamente tus propias huellas en el teléfono vinculado.

RRHH administra empleados, sedes y marcaciones desde el panel web `/admin`.

### Método de marcación

| `ATTENDANCE_METHOD` | Cómo se verifica | Servicios |
|---|---|---|
| `fingerprint` (por defecto) | Huella del celular vinculado | postgres + api |
| `face` | Reconocimiento facial en servidor, prueba de vida y anti-spoof; requiere enrolamiento aprobado por RRHH | postgres + api + face-service (`--profile face`) |

Se cambia en `.env` y se reinicia el api; la app lo lee de `GET /api/v1/me`. Las marcaciones guardan el método con que se hicieron.

### Mapas (Google Maps)

| Dónde | Qué muestra | API de Google |
|---|---|---|
| Panel → Sedes | Mapa de todas las sedes. Al crear o editar una sede: buscador de direcciones, pin que se arrastra, *Usar mi ubicación* y círculo de geocerca editable (el borde cambia el radio) | Maps JavaScript API, Places API (New) |
| Panel → Marcación | Punto marcado, margen del GPS, línea hasta la sede y resumen (distancia, radio, precisión, dentro/fuera) | Maps JavaScript API |
| Panel → Inicio | Sedes y marcaciones de hoy con iconos por estado, grupos de puntos cercanos, filtros por estado y *Ver todo* | Maps JavaScript API |
| App → Marcar | Si hay avisos de ubicación: geocerca, tu posición y margen de precisión | Maps SDK for Android |

Configuración (las keys van solo en archivos `.env`, que git ignora):

- **Panel:** `GOOGLE_MAPS_API_KEY` y `GOOGLE_MAPS_MAP_ID` en el `.env` de la raíz. Restringe la key por *Sitios web* (referrer HTTP) al dominio del panel y habilita solo Maps JavaScript API y Places API (New). Crea un Map ID en *Map Management*; sin él se usa `DEMO_MAP_ID`, que es solo para pruebas.
- **App:** `GOOGLE_MAPS_API_KEY` en `frontend/mobile/.env`. Se incrusta en el APK: restringe la key a *Apps de Android* (paquete `com.asistencia.app` + SHA-1 del certificado) y solo a Maps SDK for Android. Lo ideal es usar una key distinta a la del panel.
- Sin key, el panel muestra un aviso en lugar del mapa y el resto funciona igual.
- Los mapas solo muestran información: la geocerca la sigue decidiendo el servidor (`AttendanceVerifier`).

## Estructura del repo

| Carpeta | Qué es | Stack |
|---|---|---|
| `backend/api/` | API móvil `/api/v1` y panel `/admin` | Rails 8, Ruby 3.3.6, Postgres 16, Solid Queue |
| `backend/face-service/` | Solo modo `face`: detección, embedding y anti-spoof (interno) | Python 3.12, FastAPI, OpenCV YuNet + SFace, MiniFASNet |
| `frontend/mobile/` | App del empleado | Expo (dev build), expo-router, expo-local-authentication, VisionCamera + ML Kit (modo `face`), Bun |
| `docs/` | `api/` (contrato), `privacy/` (datos biométricos), `architecture/` (ADRs y planes) | — |

La app móvil está organizada por funcionalidad (`src/features/`, `src/shared/`, `src/app/` solo con rutas). Las razones están en [ADR-001](docs/architecture/ADR-001-estructura-monorepo.md).

El contrato completo está en [docs/api/CONTRATO-API.md](docs/api/CONTRATO-API.md).

## Arranque (backend en Docker)

```bash
cp .env.example .env          # y genera secretos: openssl rand -hex 64
docker compose up -d --build  # postgres + api (modo huella)
curl localhost:3000/up        # Rails

# Solo con ATTENDANCE_METHOD=face:
docker compose --profile face up -d --build
curl localhost:8000/health    # face-service
```

Abre el panel en http://localhost:3000/admin con `ADMIN_EMAIL` y `ADMIN_PASSWORD` del `.env`.

Para los tests, consulta [backend/api/README.md](backend/api/README.md) y [backend/face-service/README.md](backend/face-service/README.md).

## Móvil

Consulta [frontend/mobile/README.md](frontend/mobile/README.md). En resumen: `bun install`, pon `EXPO_PUBLIC_API_URL` con la IP LAN de esta PC y ejecuta `bunx expo run:android` con un celular físico conectado. La app no funciona en Expo Go.

## Flujo

1. El empleado inicia sesión y ese celular queda vinculado.
2. Acepta el consentimiento y enrola su rostro con 3 fotos: frente, izquierda y derecha.
3. RRHH aprueba el enrolamiento en `/admin/enrollments`.
4. El empleado marca: pasa el reto de liveness, se toma la foto y se envía con su GPS. El servidor responde `verified`, `rejected` o `flagged`.
5. RRHH revisa las marcaciones `flagged` o `rejected` y puede aprobarlas a mano.
