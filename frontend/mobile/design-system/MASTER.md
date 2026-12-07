# Sistema de diseño — Asistencia (app móvil)

Fuente de verdad visual. Toda pantalla usa **solo** los tokens de `src/shared/ui/theme.ts` y los componentes de `src/shared/ui/components/`. Prohibido: colores hex, `fontSize` o `fontFamily` sueltos en las pantallas.

Origen: recomendación de *ui-ux-pro-max* ("Minimalism & Swiss Style" + tipografía corporativa), con la paleta "security blue + protected green", que comunica confianza y verificación.

## Principios
1. **Confianza y claridad.** La app verifica identidad: el estado (verificada, en revisión, rechazada) siempre se ve con **icono + texto + color**, nunca solo con color.
2. **Una acción principal por pantalla.** Un solo botón `primary`; el resto `secondary`, `tonal` o `ghost`.
3. **Mismo motivo visual en todo.** Iconos dentro de un *tile* redondeado con fondo suave (`IconTile`). Tarjetas blancas sobre fondo gris azulado. Encabezados con overline + título.
4. **Flujo guiado.** Onboarding de 4 pasos (Cuenta → Consentimiento → Rostro → Aprobación) con `StepIndicator` en cada pantalla del flujo.

## Color (modo claro; `userInterfaceStyle: 'light'`)
| Token | Hex | Uso |
|---|---|---|
| `primary` | `#0369A1` | Acción principal, enlaces, foco (5.9:1 sobre blanco) |
| `primaryPressed` | `#075985` | Estado presionado |
| `primaryDeep` | `#0B3A5B` | Tarjeta héroe del inicio, cabecera de cámara |
| `primarySoft` | `#E0F2FE` | Fondos de tile/chip informativos |
| `background` | `#F3F6F9` | Fondo de pantalla |
| `surface` | `#FFFFFF` | Tarjetas, inputs |
| `surfaceMuted` | `#EAF0F5` | Filas secundarias, inputs deshabilitados |
| `text` | `#0C1D2E` | Texto principal |
| `textMuted` | `#4F5E6F` | Texto secundario (≥4.5:1) |
| `textSubtle` | `#7B8898` | Solo iconos y texto grande |
| `border` | `#D5DEE7` | Bordes y divisores |
| `success` / `successSoft` | `#15803D` / `#DCFCE7` | Verificada |
| `warning` / `warningSoft` | `#B45309` / `#FEF3C7` | Observada, pendiente de RRHH |
| `danger` / `dangerSoft` | `#B91C1C` / `#FEE2E2` | Rechazada, errores, cerrar sesión |

## Tipografía
- Títulos y etiquetas: **Lexend** (500/600/700). Cuerpo: **Source Sans 3** (400/600).
- Escala (`type.*`): `display` 32, `title` 24, `headline` 18, `body` 16, `bodyStrong` 16, `label` 14, `caption` 13, `overline` 12 (mayúsculas, tracking 0.8), `clock` 44 (números tabulares).
- Se usan siempre a través de `<AppText variant="…">`.

## Espaciado, forma y elevación
- Escala 4/8: `xs 4 · sm 8 · md 16 · lg 24 · xl 32 · xxl 48`. Margen de pantalla `lg`; separación entre secciones `lg`; dentro de una tarjeta `md`.
- Radios: `sm 8` (chips, tiles pequeños) · `md 14` (inputs, botones, tiles) · `lg 20` (tarjetas) · `xl 28` (tarjeta héroe, botón de marcar).
- Elevación: `elevation.card` (sombra muy suave) y `elevation.raised` (botón flotante o héroe). Nada más.
- Iconos: Ionicons **outline** en todo (filled solo para el estado activo del tab). Tamaños `icon.sm 16 · md 20 · lg 24 · xl 32 · hero 44`.

## Interacción
- Área táctil mínima 48 dp (`MIN_TOUCH`); `hitSlop` en iconos sueltos.
- Al presionar: opacidad 0.9 + escala 0.98 (sin mover el layout). Vibración ligera en la acción principal y en el resultado de la marcación (éxito o error).
- Botones con `loading` deshabilitan y muestran spinner. Deshabilitado = opacidad 0.45.
- Animaciones de 150 a 300 ms (`motion.*`). Respetar "reducir movimiento" del sistema.

## Componentes (`src/shared/ui/components/`)
`AppText`, `Icon`, `IconTile`, `IconButton`, `Button`, `TextField`, `Card`, `Notice`, `StatusChip`, `Screen`, `ScreenHeader`, `StepIndicator`, `EmptyState`, `Avatar`, `InfoRow`, `BrandMark`, `Divider`. Animaciones de entrada: `enterUp`/`enterFade` en `motion.ts` (respetan "reducir movimiento").

## Mapa de estados → visual
| Estado | Icono | Tono |
|---|---|---|
| verified | `checkmark-circle-outline` | success |
| pending | `time-outline` | info (primary) |
| flagged | `alert-circle-outline` | warning |
| rejected | `close-circle-outline` | danger |
| queued (local) | `cloud-upload-outline` | neutral |
| failed_local | `cloud-offline-outline` | danger |
