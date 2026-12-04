# Asistencia — registro de personal con reconocimiento facial

Cada empleado marca entrada y salida desde su propio celular. La app prueba que es la persona correcta con reconocimiento facial (se hace en el servidor) y además revisa:

- **Liveness:** un reto aleatorio (parpadear, girar la cabeza o sonreír) en la app y un modelo anti-spoof en el servidor, para que una foto o una pantalla no sirvan.
- **Geocerca:** la ubicación GPS tiene que estar dentro del radio de la sede. Si la ubicación es simulada, se rechaza.
- **Dispositivo vinculado:** cada empleado puede marcar solo desde un celular. RRHH lo puede restablecer.
- **Modo offline:** sin internet, la marcación se guarda en una cola. Se sincroniza al volver la red y el servidor la verifica en ese momento.

RRHH administra empleados, sedes, enrolamientos y marcaciones desde el panel web `/admin`.

| Carpeta | Qué es | Stack |
|---|---|---|
| `api/` | API móvil `/api/v1` y panel `/admin` | Rails 8, Ruby 3.3.6, Postgres 16, Solid Queue |
| `face-service/` | Detección, embedding y anti-spoof (interno) | Python 3.12, FastAPI, OpenCV YuNet + SFace, MiniFASNet |
| `mobile/` | App del empleado | Expo (dev build), expo-router, VisionCamera + ML Kit, Bun |
| `docs/` | Contrato entre componentes y política de datos | — |

El contrato completo está en [docs/CONTRATO-API.md](docs/CONTRATO-API.md).

## Arranque (backend en Docker)

```bash
cp .env.example .env          # y genera secretos: openssl rand -hex 64
docker compose up -d --build  # postgres + face-service + api
curl localhost:8000/health    # face-service
curl localhost:3000/up        # Rails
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
