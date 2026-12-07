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

### Mapas

El panel y la app usan **MapLibre** con mapas de **OpenFreeMap**: gratis, sin API key, sin registro ni tarjeta.

- **Panel:** al crear o editar una sede, se ubica el punto en el mapa (clic, arrastre o *Usar mi ubicación*) y se ve el radio de la geocerca. El detalle de cada marcación muestra el punto marcado frente a la geocerca, y el panel principal muestra el mapa de las marcaciones del día.
- **App:** cuando hay un aviso de ubicación (fuera de la sede, GPS poco preciso), el paso *Antes de continuar* muestra la geocerca y la posición del empleado.
- **Cambiar de proveedor** (MapTiler, Stadia o servidor propio): basta con la URL del estilo, `MAP_STYLE_URL` en el `.env` del backend y `EXPO_PUBLIC_MAP_STYLE_URL` en `mobile/.env`. No hay que tocar código.
- Los mapas solo muestran información: la geocerca la sigue decidiendo el servidor (`AttendanceVerifier`).

| Carpeta | Qué es | Stack |
|---|---|---|
| `api/` | API móvil `/api/v1` y panel `/admin` | Rails 8, Ruby 3.3.6, Postgres 16, Solid Queue |
| `face-service/` | Solo modo `face`: detección, embedding y anti-spoof (interno) | Python 3.12, FastAPI, OpenCV YuNet + SFace, MiniFASNet |
| `mobile/` | App del empleado | Expo (dev build), expo-router, expo-local-authentication, VisionCamera + ML Kit (modo `face`), Bun |
| `docs/` | Contrato entre componentes y política de datos | — |

El contrato completo está en [docs/CONTRATO-API.md](docs/CONTRATO-API.md).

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

Para los tests, consulta [api/README.md](api/README.md) y [face-service/README.md](face-service/README.md).

## Móvil

Consulta [mobile/README.md](mobile/README.md). En resumen: `bun install`, pon `EXPO_PUBLIC_API_URL` con la IP LAN de esta PC y ejecuta `bunx expo run:android` con un celular físico conectado. La app no funciona en Expo Go.

## Flujo

1. El empleado inicia sesión y ese celular queda vinculado.
2. Acepta el consentimiento y enrola su rostro con 3 fotos: frente, izquierda y derecha.
3. RRHH aprueba el enrolamiento en `/admin/enrollments`.
4. El empleado marca: pasa el reto de liveness, se toma la foto y se envía con su GPS. El servidor responde `verified`, `rejected` o `flagged`.
5. RRHH revisa las marcaciones `flagged` o `rejected` y puede aprobarlas a mano.
