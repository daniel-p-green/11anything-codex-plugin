import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export interface ElectronAppLike {
  isReady(): boolean;
  on(event: string, listener: () => void): void;
  removeListener(event: string, listener: () => void): void;
}

export interface GlobalShortcutLike {
  register(accelerator: string, callback: () => void): boolean;
  unregister(accelerator: string): void;
}

interface ElectronLike {
  app: ElectronAppLike;
  globalShortcut: GlobalShortcutLike;
}

function getElectron(): ElectronLike {
  return require("electron") as ElectronLike;
}

export interface BindGlobalShortcutOptions {
  accelerator?: string;
  app?: ElectronAppLike;
  globalShortcut?: GlobalShortcutLike;
  open: () => void | Promise<void>;
  when?: () => boolean;
}

function defaultAccelerator(): string {
  return process.platform === "darwin" ? "CommandOrControl+K" : "Control+K";
}

export function bindGlobalShortcut({
  accelerator = defaultAccelerator(),
  app = getElectron().app,
  globalShortcut = getElectron().globalShortcut,
  open,
  when
}: BindGlobalShortcutOptions) {
  const register = () => {
    globalShortcut.register(accelerator, () => {
      if (when?.() === false) {
        return;
      }
      void open();
    });
  };

  if (app.isReady()) {
    register();
  } else {
    app.on("ready", register);
  }

  const onWillQuit = () => {
    globalShortcut.unregister(accelerator);
  };

  app.on("will-quit", onWillQuit);

  return {
    accelerator,
    dispose() {
      app.removeListener("ready", register);
      app.removeListener("will-quit", onWillQuit);
      globalShortcut.unregister(accelerator);
    }
  };
}

