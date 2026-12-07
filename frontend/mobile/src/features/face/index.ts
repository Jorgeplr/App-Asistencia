// API pública de la funcionalidad "face": lo único que otras funcionalidades y app/ pueden importar.

export { CameraPermissionGate } from './camera/CameraPermissionGate';
export { FaceCamera, type FaceCameraHandle } from './camera/FaceCamera';
export { OvalOverlay } from './camera/OvalOverlay';
export { FACE_STATUS_VISUAL } from './faceStatus';
export { type ChallengeSnapshot, type FaceSample, LivenessChallenge, type LivenessStep } from './liveness/challenge';
