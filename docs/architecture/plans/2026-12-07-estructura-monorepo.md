# Reestructuración del monorepo: plan de implementación

> **Para agentes:** sub-skill requerido: superpowers:executing-plans (ejecución en línea). Los pasos usan casillas (`- [x]`).

**Objetivo:** reorganizar el repo en `backend/` + `frontend/` y la app móvil por funcionalidad (`features/` + `shared/`), sin cambiar el comportamiento y sin perder los datos de Docker.

**Arquitectura:** la refactorización es solo de estructura: no cambia la lógica. Los movimientos se hacen con `git mv` para conservar el historial. En la app móvil, los imports `@/…` se reescriben con un script de mapeo; las rutas de expo-router quedan como reexportaciones de las pantallas de cada funcionalidad. Las fronteras se protegen con `no-restricted-imports` de ESLint.

**Stack:** Rails 8 (Docker), Expo SDK 58 / TypeScript / Jest / ESLint flat config, Bun, Python (face-service).

**Diseño aprobado:** [ADR-001](../ADR-001-estructura-monorepo.md).

**Restricciones:**
- No compilar la app Android: el usuario la compila (`prebuild --clean`).
- El proyecto de Compose sigue llamándose `asistencia`, para que los volúmenes `asistencia_postgres_data` y `asistencia_api_storage` no cambien.
- La verificación en verde es la red de seguridad: `bin/rails test` (Docker), `tsc --noEmit`, `expo lint` y `jest` deben pasar al terminar cada tarea.

---

## Mapa de archivos

### Primer nivel

| Antes | Después |
|---|---|
| `api/` | `backend/api/` |
| `face-service/` | `backend/face-service/` |
| `mobile/` | `frontend/mobile/` |
| `docs/CONTRATO-API.md` | `docs/api/CONTRATO-API.md` |
| `docs/DATOS-BIOMETRICOS.md` | `docs/privacy/DATOS-BIOMETRICOS.md` |
| — | `docs/architecture/ADR-001-estructura-monorepo.md` |

### App móvil (`frontend/mobile/src/`)

| Antes | Después |
|---|---|
| `api/*` (client, endpoints, http, photoPart, types, `__tests__`) | `shared/api/*` |
| `auth/tokens.ts` | `shared/api/tokens.ts` (lo usa el cliente HTTP: infraestructura, no funcionalidad) |
| `components/*` | `shared/ui/components/*` |
| `theme.ts` | `shared/ui/theme.ts` |
| `device/*` · `hooks/*` | `shared/device/*` · `shared/hooks/*` |
| `config.ts` · `texts.ts` | `shared/config.ts` · `shared/texts.ts` |
| `auth/*` (identifier, passwordRules, store, useMe, `__tests__`) | `features/auth/*` |
| `offline/*` | `features/attendance/offline/*` |
| `biometric/*` + `content/biometricPolicy.ts` | `features/biometrics/*` |
| `camera/*` · `liveness/*` + `content/faceStatus.ts` | `features/face/camera/*` · `features/face/liveness/*` · `features/face/faceStatus.ts` |
| `geo/*` | `features/location/*` |
| `content/helpFaq.ts` | `features/help/helpFaq.ts` |

### Pantallas (las rutas en `app/` quedan como reexportaciones de una línea)

| Ruta | Pantalla |
|---|---|
| `app/(auth)/login.tsx` | `features/auth/screens/LoginScreen.tsx` |
| `app/(app)/password.tsx` | `features/auth/screens/ChangePasswordScreen.tsx` |
| `app/(app)/(tabs)/index.tsx` | `features/attendance/screens/HomeScreen.tsx` |
| `app/(app)/(tabs)/history.tsx` | `features/attendance/screens/HistoryScreen.tsx` |
| `app/(app)/mark.tsx` | `features/attendance/screens/MarkScreen.tsx` + `features/attendance/components/mark/*` |
| `app/(app)/(tabs)/profile.tsx` | `features/profile/screens/ProfileScreen.tsx` |
| `app/(app)/biometrics.tsx` | `features/biometrics/screens/BiometricsScreen.tsx` |
| `app/(app)/help.tsx` | `features/help/screens/HelpScreen.tsx` |
| `app/consent.tsx` · `enroll.tsx` · `enroll-pending.tsx` | `features/face/screens/ConsentScreen.tsx` · `EnrollScreen.tsx` · `EnrollPendingScreen.tsx` |

Los `_layout.tsx` se quedan en `app/`, porque definen la navegación.

---

### Tarea 0: rama

- [x] `git switch -c refactor/estructura-monorepo`

### Tarea 1: primer nivel (`backend/`, `frontend/`, `docs/`)

**Archivos:** `docker-compose.yml`, `.gitignore`, `README.md`, `backend/api/README.md`, `backend/face-service/README.md`, `frontend/mobile/README.md`, `docs/**`.

- [x] Detener los contenedores que montan `./api` (solo `api-test` lo monta; no hay que detener nada que esté corriendo).
- [x] Mover:
  ```bash
  mkdir -p backend frontend docs/api docs/privacy
  git mv api backend/api && git mv face-service backend/face-service && git mv mobile frontend/mobile
  git mv docs/CONTRATO-API.md docs/api/ && git mv docs/DATOS-BIOMETRICOS.md docs/privacy/
  ```
- [x] `docker-compose.yml`: agregar `name: asistencia` en la primera línea y reemplazar `./api` → `./backend/api` y `./face-service` → `./backend/face-service`.
- [x] `.gitignore`: `face-service/…` → `backend/face-service/…` y `api/storage/` → `backend/api/storage/`.
- [x] Reescribir en todos los `*.md` las rutas `api/`, `mobile/`, `face-service/`, `docs/CONTRATO-API.md` y `docs/DATOS-BIOMETRICOS.md`, y comprobar con `grep` que no quede ninguna vieja.
- [x] Verificar: `docker compose config --services` (lista postgres y api), `docker compose --profile test run --rm api-test` (todo en verde) y `cd frontend/mobile && bunx tsc --noEmit && bunx jest` (en verde).
- [x] Commit: `refactor: separar el repo en backend/ y frontend/`.

### Tarea 2: módulos de la app a `shared/` y `features/`

- [x] Mover con `git mv` según el mapa de la app móvil.
- [x] Reescribir los imports con `scripts/rewrite-imports.mjs` (temporal, fuera del repo). Para cada archivo `src/**/*.{ts,tsx}`, reemplaza el especificador `@/<viejo>` por `@/<nuevo>` según la tabla (por ejemplo `@/auth/tokens` → `@/shared/api/tokens`, `@/components/X` → `@/shared/ui/components/X`, `@/theme` → `@/shared/ui/theme`, `@/content/helpFaq` → `@/features/help/helpFaq`). En los archivos movidos, los relativos `./tokens` y `../X` se recalculan a partir de la ruta nueva.
- [x] `bunx tsc --noEmit`, `bunx expo lint` y `bunx jest` en verde.
- [x] Commit: `refactor(mobile): organizar src en shared/ y features/`.

### Tarea 3: pantallas a `features/*/screens`

- [x] `git mv` de cada ruta a su pantalla (tabla de pantallas), renombrando la función por defecto (`export default function LoginScreen`).
- [x] Crear cada ruta como reexportación: `export { default } from '@/features/auth/screens/LoginScreen';`.
- [x] Verificar `tsc`, lint y jest. Commit: `refactor(mobile): pantallas dentro de su funcionalidad`.

### Tarea 4: dividir `MarkScreen`

- [x] Extraer a `features/attendance/components/mark/` los componentes `Stage.tsx` (+ `Waiting`), `LivenessStep.tsx`, `BiometricStep.tsx`, `ResultView.tsx` y `styles.ts` (estilos compartidos), sin cambiar su JSX ni su lógica.
- [x] `MarkScreen.tsx` queda con el estado, el flujo de fases y el envío.
- [x] Verificar `tsc`, lint y jest. Commit: `refactor(mobile): dividir la pantalla de marcar por pasos`.

### Tarea 5: API pública por funcionalidad y fronteras con ESLint

- [x] `features/<f>/index.ts` exporta solo lo que usan otras funcionalidades o `app/`.
- [x] Los imports entre funcionalidades pasan a `@/features/<f>`; dentro de una funcionalidad se usan rutas relativas. Las pantallas no entran en los barrels, para evitar ciclos (`attendance` ↔ `face`): `app/` las reexporta desde `@/features/<f>/screens/<Pantalla>`.
- [x] `eslint.config.js`: `no-restricted-imports` prohíbe `@/features/*/**` en `src/features/**` (dentro de la misma funcionalidad se usan relativos); en `src/app/**`, una regex permite solo `screens/<Pantalla>`; en `src/shared/**` prohíbe `@/features/**`.
- [x] Verificar `tsc`, lint y jest. Commit: `refactor(mobile): API pública por funcionalidad y reglas de dependencias`.

### Tarea 6: documentación

- [x] `docs/architecture/ADR-001-estructura-monorepo.md` (contexto, decisión, alternativas, consecuencias).
- [x] Sección "Estructura" en `README.md` y `frontend/mobile/README.md`; `design-system/MASTER.md` con las rutas nuevas.
- [x] Commit: `docs: ADR-001 y guías con la nueva estructura`.

### Tarea 7: verificación final

- [x] Buscar las rutas viejas en el repo (`git grep -nE "(^|[^/])(api|mobile|face-service)/" -- '*.md' '*.yml' '*.json' '*.ts'`) y revisar los resultados a mano.
- [x] Rails en verde en Docker; `tsc`, lint y jest en verde; `docker compose config` sin errores.
- [x] Que el usuario sepa que, en su próximo build, debe ejecutar `bun run prebuild --clean`.
