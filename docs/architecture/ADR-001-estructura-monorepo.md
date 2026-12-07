# ADR-001: estructura del monorepo y de la app móvil

- **Estado:** aceptada
- **Fecha:** 2026-12-07
- **Plan de implementación:** [plans/2026-12-07-estructura-monorepo.md](plans/2026-12-07-estructura-monorepo.md)

## Contexto

El repo tenía en la raíz `api/`, `face-service/`, `mobile/` y `docs/`, todo al mismo nivel. A primera vista no se distinguía qué corre en el servidor y qué en el celular.

La app móvil estaba organizada por tipo de archivo (`api/`, `auth/`, `camera/`, `components/`, `content/`, `geo/`, `liveness/`, `offline/`…), con las pantallas completas dentro de `app/`. Esto traía dos problemas:

- Para cambiar una funcionalidad, como marcar asistencia, había que tocar cinco o seis carpetas.
- `app/(app)/mark.tsx` tenía 939 líneas, con cuatro componentes internos.

Además, nada impedía que un módulo importara las piezas internas de otro.

## Decisión

### Primer nivel

```
backend/
  api/            Rails 8: API móvil /api/v1 y panel /admin
  face-service/   FastAPI: reconocimiento facial (solo modo face)
frontend/
  mobile/         Expo / React Native: app del empleado
docs/
  api/            contrato entre componentes
  privacy/        política de datos biométricos
  architecture/   ADRs y planes
docker-compose.yml
```

`docker-compose.yml` fija `name: asistencia`. Así, el proyecto de Compose y sus volúmenes (`asistencia_postgres_data`, `asistencia_api_storage`) no dependen del nombre de la carpeta.

### App móvil: por funcionalidad

```
src/
  app/        solo rutas de expo-router: _layout.tsx y reexportaciones de una línea
  features/   una carpeta por funcionalidad: screens/, components/, lógica, index.ts
  shared/     infraestructura sin dominio: api/, ui/ (theme + componentes), device/, hooks/, config, texts
```

Reglas de dependencias, que ESLint verifica con `no-restricted-imports` en `frontend/mobile/eslint.config.js`:

1. Una funcionalidad importa a otra **solo por su API pública**, `@/features/<f>` (su `index.ts`).
2. Dentro de una funcionalidad, los imports son **relativos**.
3. `shared/` **no depende** de `features/`.
4. `app/` puede importar `@/features/<f>/screens/<Pantalla>` para reexportar pantallas.

Los `index.ts` exportan solo lo que usan otras funcionalidades, y **nunca pantallas**. Así se evitan ciclos entre barrels: por ejemplo, `attendance` usa la cámara de `face`, y el enrolamiento de `face` usa `nextKind` de `attendance`.

## Alternativas descartadas

- **`apps/` + `packages/` (estilo Turborepo/Nx):** sin código compartido entre proyectos, no aporta nada y suma herramientas.
- **Mantener la app organizada por tipo de archivo:** las fronteras entre funcionalidades seguían implícitas y las pantallas seguían creciendo.
- **Barrels que también exportan pantallas:** generan ciclos de imports, y Metro avisa con "Require cycle".

## Consecuencias

- Los movimientos se hicieron con `git mv`, en commits de solo renombres; `git log --follow` conserva el historial.
- El primer build nativo después del cambio necesita `bun run prebuild --clean`, porque cambió la ruta del proyecto.
- Una funcionalidad nueva se crea en `features/<nueva>/` con su `index.ts`. Si necesita una ruta, se agrega en `app/` como reexportación.
- Si un archivo de `shared/` necesita algo de una funcionalidad, es señal de que ese algo debería estar en `shared/`, o de que el archivo debería estar en la funcionalidad.
