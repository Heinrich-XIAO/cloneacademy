// The one place the renderer finds its native side: the Electron preload, or the Android WebView bridge.
import type { KhanBridge, UpdateBridge } from "@shared/ipc";
import { androidKhanBridge } from "./android";

declare global {
  interface Window {
    /** Exposed by the Electron preload script. Missing on Android. */
    khan?: KhanBridge;
    /** Exposed by the Electron preload script. Missing on Android, where the update pill hides. */
    cloneacademyUpdate?: UpdateBridge;
  }
}

function pickKhan(): KhanBridge {
  if (window.khan) return window.khan;
  if (window.CloneAcademyNative) return androidKhanBridge(window.CloneAcademyNative);
  throw new Error("CloneAcademy needs the desktop app or the Android app");
}

export const khan: KhanBridge = pickKhan();

/** Undefined on Android: the update pill renders nothing when there is no updater. */
export const updater: UpdateBridge | undefined = window.cloneacademyUpdate;

export type { CloneAcademyNative } from "./android";
