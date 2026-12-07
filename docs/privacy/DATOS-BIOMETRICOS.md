# Política de datos biométricos (borrador técnico)

> Borrador técnico. Debe revisarlo el área legal según la ley de protección de datos personales aplicable (en Ecuador, la LOPDP), que trata los datos biométricos como **datos sensibles**.

## Qué se guarda

| Dato | Dónde | Para qué |
|---|---|---|
| 3 fotos de enrolamiento | Active Storage (volumen `api_storage`, privado) | Que RRHH revise y apruebe el enrolamiento |
| Embedding facial (128 números) | `face_templates.embedding` | Comparar 1:1 en cada marcación |
| Foto de cada marcación | Active Storage | Evidencia y auditoría de la marcación |
| GPS, precisión, ubicación simulada | `attendance_records` | Geocerca |
| ID del dispositivo | `devices` | Vincular el celular al empleado |

El face-service **no guarda nada**: recibe la imagen, devuelve el resultado y la descarta.

## Controles

- Consentimiento explícito y versionado (`employees.consent_at`, `consent_version`) antes de enrolar.
- Las fotos solo se ven desde el panel con sesión de admin; no hay URLs públicas.
- La comunicación Rails ↔ face-service va por la red interna de Docker con `X-Internal-Key`.
- En producción: HTTPS obligatorio (proxy delante y `ASSUME_SSL=true`), disco cifrado y backups cifrados.

## Retención (proponer al área legal)

- Fotos de marcación: purgar después de **90 días** (job programado pendiente). El registro de la marcación se queda.
- Embeddings y fotos de enrolamiento: borrar cuando el empleado deja la empresa o retira su consentimiento ("Restablecer rostro" en el panel).
- Derechos del titular: acceso, rectificación y eliminación, a cargo de RRHH desde el panel.
