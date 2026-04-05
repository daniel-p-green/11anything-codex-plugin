import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("fixtureBridge", {
  invoke(channel: string) {
    return ipcRenderer.invoke(channel);
  }
});
