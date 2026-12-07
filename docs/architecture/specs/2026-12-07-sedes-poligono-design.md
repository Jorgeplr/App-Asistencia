# Sedes con geocerca de círculo o polígono, creadas desde el mapa

- **Estado:** aprobado (2026-12-07)
- **Alcance:** panel RRHH (Rails), contrato API, app móvil (Expo)

## Objetivo

RRHH puede crear una sede tocando un punto del mapa de Sedes y delimitar su área con **círculo** (centro + radio, como hoy) o **polígono** (dibujado vértice a vértice). Servidor y app aplican la misma regla a ambas formas.

## No objetivos

- PostGIS o consultas espaciales en la base de datos.
- Polígonos con huecos o varias áreas por sede.
- Crear y guardar la sede sin salir del mapa: el mapa solo inicia el flujo; el formulario sigue siendo el lugar donde se guarda.

## 1. Datos

Migración en `sites`:

| Columna | Tipo | Regla |
|---|---|---|
| `shape` | `string`, `null: false`, default `"circle"` | `circle` o `polygon` |
| `polygon` | `jsonb`, nullable | `[[lat, lng], …]`, abierto (sin repetir el primer punto). `nil` si `shape = circle`. |

Las sedes existentes quedan como `circle` sin tocar sus datos.

Para `shape = polygon`, el modelo calcula al guardar (callback `before_validation`):

- `latitude`/`longitude` = **centroide** del área del polígono (fórmula del área con signo sobre una proyección local equirectangular). Se usa para el pin, `google_maps_url`, la "distancia a la sede" y para centrar mapas.
- `radius_m` = distancia máxima del centroide a un vértice, redondeada hacia arriba, mínimo 1. Es el **círculo que envuelve el polígono**: una versión vieja de la app, que solo conoce `radius_m`, avisa de forma aproximada (más permisiva) y el servidor sigue decidiendo con el polígono.

Validaciones del polígono (`Site`):

- Entre 3 y 50 vértices; cada uno con `lat ∈ [-90, 90]` y `lng ∈ [-180, 180]` numéricos.
- Simple: ningún par de lados no adyacentes se cruza.
- Área mayor que 0 (los puntos no pueden ser colineales).
- Todos los vértices a ≤ 10 000 m del centroide (mismo tope que `radius_m`).

Errores en español, con el estilo del resto del modelo (por ejemplo: "El área debe tener entre 3 y 50 puntos", "Los lados del área no pueden cruzarse").

## 2. Regla de geocerca

Con `allowance = min(max(accuracy_m, 0), 100)`:

- **Círculo (sin cambios):** dentro si `haversine(centro, punto) ≤ radius_m + allowance`.
- **Polígono:** dentro si el punto está **dentro del polígono** (ray casting), o si su **distancia al borde** es ≤ `allowance`.

Distancias del polígono: se proyecta en un plano local equirectangular centrado en el centroide (`x = Δlng·cos(lat0)·R`, `y = Δlat·R`). El error es despreciable a la escala de una sede (≤ 10 km). La distancia al borde es el mínimo de la distancia punto-segmento a cada lado.

`Geofence::Result` mantiene `distance_m` = distancia haversine al centro/centroide (lo que se guarda en `attendance_records.distance_m` y se muestra hoy) y agrega `outside_by_m`: cuántos metros fuera del área está el punto (`0.0` si está dentro, sin contar `allowance`). Así no cambia la semántica de las columnas existentes.

El paso de `AttendanceVerifier` no cambia: sigue usando `result.within`.

## 3. Panel

### Mapa de Sedes (`admin/sites#index`)

- Dibuja cada sede con su forma: círculo o polígono, con el mismo estilo de hoy.
- Clic en un punto vacío del mapa: aparece un InfoWindow con las coordenadas y el botón **"Crear sede aquí"**, que lleva a `new_admin_site_path(lat:, lng:)`.
- El botón "Nueva sede" sigue igual.

### Formulario (`new` / `edit`)

- `new` acepta `lat`/`lng` por query: centra el mapa y pone el pin ahí. Si los valores no son números o están fuera de rango, se ignoran.
- Selector segmentado **Círculo | Polígono** (radio buttons accesibles con el estilo de chips del panel). Campo `site[shape]`.
- **Círculo:** idéntico a hoy (buscador, pin arrastrable, *Usar mi ubicación*, borde editable, campo de radio).
- **Polígono:**
  - Clic en el mapa agrega un vértice al final.
  - `google.maps.Polygon` con `editable: true`: los vértices se arrastran y los puntos medios crean vértices nuevos.
  - Botones *Deshacer punto* (quita el último) y *Borrar forma*.
  - Texto vivo: "N puntos · ~X m²" y una ayuda ("Haz clic en el mapa para marcar las esquinas del área").
  - Campo oculto `site[polygon]` con el JSON de vértices, sincronizado en cada cambio.
  - El campo de radio se oculta (lo calcula el servidor); latitud y longitud se muestran como solo lectura (centroide).
  - Al cambiar de Círculo a Polígono con el polígono vacío, se propone un cuadrado inicial inscrito en el círculo actual, para no empezar de cero. Al volver a Círculo se conserva el polígono en memoria, pero solo se envía `shape = circle`.
- El buscador de direcciones y *Usar mi ubicación* mueven el mapa en ambos modos. En modo círculo, además mueven el pin.
- Sin key de Google Maps, el formulario sigue funcionando para círculo (campos numéricos). El modo polígono requiere el mapa: se muestra el aviso existente y el selector queda deshabilitado.

### Otras vistas

`attendance_records#show` y el mapa de Inicio (`dashboard#show`) dibujan polígono o círculo según la sede. Los helpers `*_map_config` de `MapsHelper` incluyen `shape` y `polygon`.

### Controlador

`Admin::SitesController#site_params` permite `shape` y `polygon`. `polygon` llega como string JSON y se parsea en el modelo (`polygon=` acepta string o array). Un JSON inválido produce el error de validación "El área no es válida".

## 4. API y contrato

`GET /api/v1/me` (`EmployeePresenter`) agrega en `site`:

```json
{ "shape": "polygon", "polygon": [[-2.1705, -79.9228], [-2.1712, -79.9221], [-2.1716, -79.9230]] }
```

Para `circle`, `"polygon": null`. Los campos son nuevos, así que las apps instaladas los ignoran. `docs/api/CONTRATO-API.md` documenta los campos y la regla del polígono (§2 y paso 3 del verificador).

## 5. App móvil

- `Site` (`shared/api/types.ts`): `shape: 'circle' | 'polygon'` y `polygon: [number, number][] | null`. Si `shape` no llega (servidor viejo), se trata como `circle`.
- `features/location/geofence.ts`:
  - `checkGeofence` aplica la regla de la sección 2.
  - Devuelve `{ within, distance_m, allowed_m, outside_by_m }`. Para polígono, `allowed_m` es el margen (`allowance`).
  - Funciones puras nuevas: `pointInPolygon`, `distanceToPolygonEdgeM` y el helper de proyección.
- `MarkScreen` (aviso de ubicación):
  - Círculo: el texto de hoy.
  - Polígono: "Pareces estar fuera del área de tu sede (Nombre): a unos X m del borde."
- `SiteMap`: dibuja `<Polygon>` (react-native-maps) cuando `shape = polygon` y encuadra el mapa en los vértices más la posición.

No se compila la app: se verifica con `tsc --noEmit`, `expo lint` y `jest`.

## 6. Pruebas

Ruby (Minitest):

- `Geofence`:
  - Polígono convexo: dentro, fuera y fuera pero dentro del margen GPS.
  - Polígono cóncavo en L: un punto en el "hueco" de la L queda fuera.
  - Margen limitado a 100 m.
  - Círculo sin regresiones.
- `Site`:
  - Calcula centroide y radio envolvente.
  - Validaciones: menos de 3 puntos, más de 50, lados cruzados, colineales, JSON inválido, vértice a más de 10 km.
  - Una sede de tipo círculo ignora `polygon`.
- Panel:
  - `new?lat=&lng=` precarga la ubicación.
  - Crear y editar una sede con polígono.
  - El mapa de Sedes incluye la forma en su configuración.
- API: `/me` incluye `shape` y `polygon`.

App (Jest), en `geofence.test.ts`: **los mismos casos** que `Geofence` en Ruby, con las mismas coordenadas, para que las dos reglas no se separen.

## 7. Riesgos

- **Proyección plana:** el error es < 0,1 % a 10 km, que es aceptable.
- **App vieja con una sede de polígono:** avisa con el círculo envolvente, que es más permisivo. Solo es un aviso; el servidor rechaza correctamente.
- **Mapas sin facturación en Google Cloud** (el aviso de la captura): el panel no puede dibujar hasta que RRHH habilite la facturación. No es un problema del código.
