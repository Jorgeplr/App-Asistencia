import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * APP_ENV=production (perfil `production` de eas.json) desactiva el tráfico HTTP en claro.
 * En desarrollo/preview se permite HTTP para hablar con la API en la IP LAN del PC.
 */
const IS_PRODUCTION = process.env.APP_ENV === 'production';

/**
 * Key de Google Maps SDK para Android (frontend/mobile/.env, nunca en git). Termina dentro del APK:
 * en Google Cloud restríngela a "Apps de Android" (paquete + SHA-1) y solo a Maps SDK for Android.
 */
const GOOGLE_MAPS_API_KEY = process.env.GOOGLE_MAPS_API_KEY ?? '';
if (!GOOGLE_MAPS_API_KEY) {
  console.warn('⚠ GOOGLE_MAPS_API_KEY vacía: el mapa de la geocerca se verá en blanco en Android.');
}

const CAMERA_PERMISSION =
  'Asistencia usa la cámara frontal para verificar tu identidad con tu rostro al marcar entrada y salida.';
const LOCATION_PERMISSION =
  'Asistencia usa tu ubicación al marcar entrada y salida para comprobar que estás en tu sede de trabajo.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Asistencia',
  slug: 'asistencia',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'asistencia',
  userInterfaceStyle: 'light',
  ios: {
    bundleIdentifier: 'com.asistencia.app',
    supportsTablet: false,
    infoPlist: {
      NSCameraUsageDescription: CAMERA_PERMISSION,
      ...(IS_PRODUCTION
        ? {}
        : { NSAppTransportSecurity: { NSAllowsArbitraryLoads: true, NSAllowsLocalNetworking: true } }),
    },
  },
  android: {
    package: 'com.asistencia.app',
    adaptiveIcon: {
      backgroundColor: '#F3F6F9', // colors.background
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    // react-native-vision-camera v5 no trae config plugin: declaramos el permiso aquí.
    permissions: ['android.permission.CAMERA'],
    blockedPermissions: ['android.permission.RECORD_AUDIO'],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        backgroundColor: '#0369A1', // colors.primary (el icono del splash es blanco)
        image: './assets/images/splash-icon.png',
        imageWidth: 76,
      },
    ],
    [
      'expo-location',
      {
        locationWhenInUsePermission: LOCATION_PERMISSION,
        locationAlwaysAndWhenInUsePermission: false,
        locationAlwaysPermission: false,
        isAndroidBackgroundLocationEnabled: false,
        isIosBackgroundLocationEnabled: false,
      },
    ],
    'expo-secure-store',
    [
      'expo-local-authentication',
      { faceIDPermission: 'Usamos Face ID para confirmar tu identidad al marcar asistencia.' },
    ],
    'expo-sqlite',
    // Mapa de la geocerca en la pantalla de marcar (Google Maps en Android, Apple Maps en iOS).
    ['react-native-maps', { androidGoogleMapsApiKey: GOOGLE_MAPS_API_KEY }],
    [
      'expo-build-properties',
      {
        android: {
          // ML Kit face detector (react-native-vision-camera-face-detector) requiere minSdk 26.
          minSdkVersion: 26,
          // SOLO desarrollo: permite http:// hacia la API en la LAN. Se apaga con APP_ENV=production.
          usesCleartextTraffic: !IS_PRODUCTION,
        },
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
  },
  extra: {
    appEnv: IS_PRODUCTION ? 'production' : 'development',
  },
});
