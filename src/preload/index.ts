import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import { IPC, UPDATE_IPC, type KhanBridge, type UpdateBridge, type UpdateStatus } from "../shared/ipc";

const bridge: KhanBridge = {
  gql: (name, variables) => ipcRenderer.invoke(IPC.gql, name, variables ?? {}),
  loginWithPassword: (input) => ipcRenderer.invoke(IPC.loginWithPassword, input),
  loginWithBrowser: () => ipcRenderer.invoke(IPC.loginWithBrowser),
  logout: () => ipcRenderer.invoke(IPC.logout),
  openOnKhan: (pathOrUrl) => ipcRenderer.invoke(IPC.openOnKhan, pathOrUrl),
};

const updateBridge: UpdateBridge = {
  status: () => ipcRenderer.invoke(UPDATE_IPC.status),
  check: () => ipcRenderer.invoke(UPDATE_IPC.check),
  install: () => ipcRenderer.invoke(UPDATE_IPC.install),
  onStatus: (listener) => {
    const handler = (_event: IpcRendererEvent, status: UpdateStatus) => listener(status);
    ipcRenderer.on(UPDATE_IPC.changed, handler);
    return () => ipcRenderer.removeListener(UPDATE_IPC.changed, handler);
  },
};

contextBridge.exposeInMainWorld("khan", bridge);
contextBridge.exposeInMainWorld("cloneacademyUpdate", updateBridge);
