/**
 * intro/trackPose.ts
 *
 * Which way round the circuit is drawn. The intro picks the pose that suits the
 * screen and publishes it here, so the page's track map shows the same shape.
 */
import { isPortraitViewport, type TrackRotation } from './introTrack';

export interface TrackPose {
  rotation: TrackRotation;
  direction: 1 | -1;
}

let pose: TrackPose = {
  rotation: isPortraitViewport(window.innerWidth, window.innerHeight) ? 0 : 90,
  direction: 1,
};
const listeners = new Set<() => void>();

export function getTrackPose(): TrackPose {
  return pose;
}

export function setTrackPose(next: TrackPose): void {
  if (next.rotation === pose.rotation && next.direction === pose.direction) return;
  pose = next;
  listeners.forEach((notify) => notify());
}

export function subscribeTrackPose(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
