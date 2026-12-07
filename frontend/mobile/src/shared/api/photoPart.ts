import { File } from 'expo-file-system';

import { ApiError, CLIENT_ERROR_STATUS } from './client';

function toFileUri(path: string): string {
  return path.startsWith('file://') || path.startsWith('content://') ? path : `file://${path}`;
}

/**
 * Adjunta una foto local a un FormData.
 *
 * Desde Expo SDK 52+ el `fetch` global es `expo/fetch`, que solo serializa strings, Blob u
 * objetos con `bytes()`. El formato clásico de React Native `{ uri, name, type }` NO es
 * compatible y hace fallar la petición antes de enviarla. `File` de expo-file-system
 * implementa `Blob`, así que se lee desde disco y se envía con su nombre y tipo.
 */
export function appendPhoto(form: FormData, field: string, uri: string): void {
  const file = new File(toFileUri(uri));
  if (!file.exists) {
    throw new ApiError(
      CLIENT_ERROR_STATUS,
      'photo_missing',
      'No se encontró la foto en el teléfono. Tómala de nuevo.',
      { field },
    );
  }
  form.append(field, file);
}
