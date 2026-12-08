// API pública de la funcionalidad "location": lo único que otras funcionalidades y app/ pueden importar.

export { SiteMap } from './SiteMap';
export { checkGeofence, isPolygonSite } from './geofence';
export { ensureLocationPermission, getGpsFix, type GpsFix, LocationError, type PermissionResult } from './location';
