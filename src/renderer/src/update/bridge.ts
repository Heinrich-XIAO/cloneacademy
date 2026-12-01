import type { UpdateBridge } from "@shared/ipc";

// The preload script exposes the updater here. It is missing in a plain browser, so readers must guard.
declare global {
  interface Window {
    cloneacademyUpdate?: UpdateBridge;
  }
}

export {};
