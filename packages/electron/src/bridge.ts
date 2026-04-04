import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export interface BrowserWindowLike {
  focus(): void;
  isMinimized?(): boolean;
  restore?(): void;
  show?(): void;
  webContents: {
    send(channel: string, payload?: unknown): void;
  };
}

export interface IpcMainLike {
  handle(channel: string, listener: () => unknown): void;
  removeHandler(channel: string): void;
}

interface ElectronLike {
  ipcMain: IpcMainLike;
}

function getElectron(): ElectronLike {
  return require("electron") as ElectronLike;
}

export interface CreateWindowActionBridgeOptions {
  browserWindow: BrowserWindowLike;
  channel?: string;
  ipcMain?: IpcMainLike;
}

export function createWindowActionBridge({
  browserWindow,
  channel = "11anything:open",
  ipcMain = getElectron().ipcMain
}: CreateWindowActionBridgeOptions) {
  const handlerChannel = `${channel}:focus`;

  const focus = () => {
    if (browserWindow.isMinimized?.()) {
      browserWindow.restore?.();
    }
    browserWindow.show?.();
    browserWindow.focus();
    browserWindow.webContents.send(channel);
    return true;
  };

  ipcMain.removeHandler(handlerChannel);
  ipcMain.handle(handlerChannel, focus);

  return {
    channel,
    focus,
    open() {
      browserWindow.webContents.send(channel);
    },
    dispose() {
      ipcMain.removeHandler(handlerChannel);
    }
  };
}
