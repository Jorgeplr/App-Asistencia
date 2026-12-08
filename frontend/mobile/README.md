# Asistencia — app móvil (Expo / React Native)

App para que cada empleado marque **entrada y salida desde su propio celular**, demostrando su
identidad con **reconocimiento facial** (hecho en el servidor), **prueba de vida activa**
(parpadear / girar / sonreír), **geocerca GPS**, **vinculación del dispositivo** y **cola offline**.

Consume la API Rails descrita en [`docs/api/CONTRATO-API.md`](../../docs/api/CONTRATO-API.md) §2.

> ⚠️ Usa módulos nativos (VisionCamera, ML Kit, SQLite…): **no funciona en Expo Go**. Necesitas un
> *development build* (`expo-dev-client`).

## Stack

- Expo SDK 58 · React Native 0.88 · React 19 · TypeScript estricto · expo-router (rutas en `src/app`)
- `react-native-vision-camera` v5 + `react-native-vision-camera-face-detector` v2 (ML Kit, Nitro Modules)
- `expo-location`, `expo-secure-store`, `expo-sqlite`, `expo-file-system`, `expo-image-manipulator`,
  `expo-crypto`, `expo-device`, `@react-native-community/netinfo`
- `@tanstack/react-query` (datos del servidor) y `zustand` (sesión y cola offline)
- `@maplibre/maplibre-react-native` v11 (mapa de la geocerca con OpenStreetMap vía OpenFreeMap, sin API key)
- Pruebas: `jest-expo`

## Requisitos

- [Bun](https://bun.sh) 1.2+ y Node 20+.
- **Opción A — build local (Android):** Android Studio con Android SDK (API 36), JDK 17, y un teléfono
  Android con *Depuración USB* activada (Ajustes → Opciones de desarrollador).
- **Opción B — build en la nube:** cuenta de Expo y EAS CLI (`bunx eas-cli login`). No necesitas Android Studio.
- iOS: requiere macOS + Xcode (o EAS). Mismo flujo con `run:ios` / perfil `development`.

### Windows: CMake 3.31.6 obligatorio para el build local

Sin esto el build nativo falla con `ninja: error: mkdir(CMakeFiles/...): No such file or directory`.
La causa: CMake mete la ruta del proyecto dos veces en cada objeto compilado y pasa de 260
caracteres. El CMake 3.22.1 que viene por defecto trae ninja 1.10.2, que no soporta rutas largas.
CMake 3.31.6 trae ninja 1.12.1, que sí las soporta
([guía oficial de Expo](https://docs.expo.dev/troubleshooting/windows-long-paths/)).

Se configura **una vez por PC**:

1. Habilita las rutas largas de Windows. En PowerShell **como administrador**, y luego reinicia:
   ```powershell
   New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem" -Name "LongPathsEnabled" -Value 1 -PropertyType DWORD -Force
   ```
2. Instala CMake 3.31.6: Android Studio → Settings → Languages & Frameworks → Android SDK →
   pestaña **SDK Tools** → marca *Show Package Details* → en **CMake** marca `3.31.6` → Apply.
3. Indica a Gradle que use esa versión **solo en esta PC**:
   ```powershell
   Add-Content "$env:USERPROFILE\.gradle\gradle.properties" "android.cmakeVersion=3.31.6"
   ```
   Va en el gradle global del usuario, no en el proyecto. Si estuviera en el proyecto, EAS Build
   (que no tiene esa versión) fallaría.
4. Borra los cachés nativos y recompila:
   ```powershell
   Remove-Item -Recurse -Force android\app\.cxx, android\app\build, node_modules\*\android\.cxx -ErrorAction SilentlyContinue
   bun run android
   ```

Si aun así falla, mueve el repo a una ruta corta (por ejemplo `C:\dev\Asistencia`) o compila en la
nube con EAS (Opción B), que corre en Linux y no tiene este límite.

## Configuración

```bash
cd frontend/mobile
bun install
cp .env.example .env
```

Edita `.env` y pon la **IP LAN de tu PC** (donde corre la API Rails en el puerto 3010):

```
EXPO_PUBLIC_API_URL=http://192.168.1.50:3010
```

En Windows obtén la IP con `ipconfig` (adaptador Wi-Fi/Ethernet, "Dirección IPv4"). El teléfono debe
estar en la **misma red** y el firewall de Windows debe permitir el puerto 3010.

> 🔓 **HTTP en claro solo para desarrollo.** `app.config.ts` habilita `usesCleartextTraffic` (Android) y
> `NSAllowsArbitraryLoads` (iOS) salvo cuando `APP_ENV=production` (perfil `production` de `eas.json`).
> En producción la API debe servirse por **HTTPS**.

`EXPO_PUBLIC_*` se incrusta en el bundle al compilar/servir: si cambias la IP, reinicia `bun run start`.

El mapa de la geocerca usa MapLibre con el estilo gratuito de OpenFreeMap (datos de OpenStreetMap) y no
necesita API key. `EXPO_PUBLIC_MAP_STYLE_URL` (opcional) lo cambia por otro estilo MapLibre. MapLibre es
código nativo: después de instalarlo o actualizarlo hay que regenerar `android/` y recompilar
(`bunx expo prebuild --clean` y `bunx expo run:android`).

## Ejecutar (development build)

### Opción A: local por USB

```bash
bunx expo run:android        # compila e instala el dev build en el teléfono conectado
# siguientes veces, solo el servidor JS:
bun run start                # = expo start --dev-client
```

### Opción B: EAS

```bash
bunx eas-cli build --profile development --platform android
# instala el APK que genera EAS en el teléfono y luego:
bun run start
```

Perfiles en `eas.json`: `development` (dev client, APK interno), `preview` (APK interno sin dev client),
`production` (HTTPS obligatorio, `APP_ENV=production`). Ajusta `EXPO_PUBLIC_API_URL` de cada perfil.

El proyecto es *managed* (CNG): **no** se versionan `android/` ni `ios/`; se regeneran con
`bunx expo prebuild`. Toda la configuración nativa vive en `app.config.ts`.

## Scripts

| comando | qué hace |
|---|---|
| `bun run start` | servidor Metro para el dev client |
| `bun run android` | `expo run:android` (build local) |
| `bun run test` | pruebas unitarias (Jest) |
| `bun run typecheck` | `tsc --noEmit` |
| `bunx expo-doctor` | diagnóstico de dependencias/config |

## Flujo de la app

1. **Login** (código o correo + contraseña). El servidor vincula el celular (`device_uuid` en
   SecureStore). Si el usuario ya está vinculado a otro teléfono → mensaje *"Este usuario está vinculado
   a otro celular. Pide a RRHH que lo restablezca."*
2. **Consentimiento** biométrico (versión `2026-12`).
3. **Registro facial**: 3 fotos guiadas (de frente, girado a tu izquierda, girado a tu derecha) con
   validación de pose en vivo y captura automática. Si el servidor rechaza alguna (`422
   enrollment_failed`) se pide repetir solo esa.
4. **En revisión** hasta que RRHH aprueba (desliza para actualizar). Si RRHH rechaza → re-registrar.
5. **Inicio**: botón grande *Marcar entrada / Marcar salida* (según `next_kind` y la cola local),
   contador de marcaciones pendientes y botón *Sincronizar*.
6. **Marcar**: permisos → GPS (detecta ubicación simulada, advierte si estás fuera de la geocerca y te
   deja confirmar) → cámara con óvalo + prueba de vida → foto (1024 px, JPEG 0.8) → envío. Sin red (o si
   la red falla) la marcación se guarda en la **cola offline** y se envía sola después con `offline=true`.
7. **Historial** (últimos 31 días, servidor + pendientes locales) y **Perfil** (datos, ID de dispositivo,
   cerrar sesión).

## Cómo probar

### Prueba de vida

- Se piden **2 pasos aleatorios** distintos entre: parpadear, girar a la izquierda, girar a la derecha,
  sonreír. Antes de empezar debes estar **solo, centrado y de frente** (|yaw| < 10°).
- Límite de **6 s por paso** y **15 s en total**. Si sales del encuadre se reinicia el paso; si aparece
  **otra persona** falla. Al terminar debes volver a mirar al frente y la foto se toma sola.
- Para probar fallos: tapa la cámara a mitad de un paso, pon a otra persona en cuadro, o espera sin
  moverte.
- En builds de desarrollo se muestra arriba el **yaw crudo de ML Kit y el normalizado**. La convención
  está centralizada en `src/features/face/liveness/yaw.ts` (`userYaw > 0` = la persona gira a **su derecha**). Si en tu
  dispositivo "gira a tu izquierda" se cumple girando a la derecha, invierte solo el signo de esa
  plataforma en `ML_KIT_YAW_SIGN`.

### Geocerca

- La regla es la del servidor: fuera si `distancia > radius_m + min(accuracy_m, 100)`.
- Si hay avisos de ubicación, el paso *Antes de continuar* muestra un mapa con la geocerca (azul) y tu
  posición (verde si estás dentro, ámbar si estás fuera), con el margen de precisión del GPS. Sin internet
  el mapa queda en gris y los avisos en texto siguen ahí.
- Para probar "fuera de sede" cambia temporalmente las coordenadas o el radio de la sede en el panel
  `/admin` → Sedes. La app avisa y te deja *Continuar de todos modos*; el servidor rechaza con
  `outside_geofence` y queda registrado.
- **GPS falso**: activa una app de ubicación simulada (Opciones de desarrollador → *Seleccionar app de
  ubicación de prueba*). La app lo detecta (`mocked`) y el servidor rechaza con `mocked_location`.

### Offline

1. Activa el **modo avión** (o apaga la API) y marca: el resultado será *"Guardada sin conexión"* y en
   Inicio aparecerá el contador de pendientes.
2. Vuelve a conectarte: se sincroniza sola al recuperar conexión o al volver la app a primer plano
   (también con el botón *Sincronizar*). El servidor la marca `pending` y la verifica en segundo plano.
3. Los errores definitivos (4xx, p. ej. `face_not_enrolled`) quedan como *"No enviada"* en Historial con
   opción de descartar; los errores de red/5xx se reintentan con *backoff* (30 s, 1 min, 2 min… máx. 30 min).
   Las fotos pendientes se guardan en `documentDirectory/pending_photos/` y se borran al enviarse.

### Dispositivo

- El `device_uuid` se genera una vez y se guarda en SecureStore. **Desinstalar la app lo borra** →
  al volver a entrar el servidor responderá `device_mismatch` y RRHH debe *Resetear dispositivo* en el panel.

## Estructura

Organizada por funcionalidad. El porqué está en
[ADR-001](../../docs/architecture/ADR-001-estructura-monorepo.md).

```
src/
  app/                 solo rutas de expo-router
    _layout.tsx        providers + navegación protegida (token, consentimiento, rostro)
    (auth)/  (app)/  (app)/(tabs)/   layouts; cada pantalla es una reexportación de una línea
  features/
    auth/              login, cambio de contraseña, store (zustand), useMe
    attendance/        inicio, historial, marcar (screens/ + components/mark/), cola offline
    biometrics/        huella del celular: disponibilidad, confirmación, errores, política
    face/              consentimiento, enrolamiento, cámara (VisionCamera + ML Kit), prueba de vida
    location/          GPS, geocerca (haversine + regla del servidor), SiteMap
    profile/  help/    perfil y ayuda (FAQ)
  shared/              infraestructura sin dominio
    api/               client (fetch + refresh single-flight), endpoints, types, tokens (SecureStore)
    ui/                theme.ts + componentes (Button, Screen, Card, StatusChip…)
    device/  hooks/    deviceId, useKeyboardVisible
    config.ts  texts.ts
```

Reglas, verificadas por `bunx expo lint`:

- Otra funcionalidad se importa solo por su API pública (`@/features/<f>`, su `index.ts`).
- Dentro de una funcionalidad, los imports son relativos.
- `shared/` no importa nada de `features/`.
- `app/` solo reexporta pantallas (`@/features/<f>/screens/<Pantalla>`).

Para una funcionalidad nueva: crea `features/<nueva>/` con `screens/` e `index.ts`, y agrega la ruta en
`app/` con `export { default } from '@/features/<nueva>/screens/<Pantalla>';`.
