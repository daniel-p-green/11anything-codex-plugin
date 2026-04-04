import { createWindowActionBridge } from "./bridge";
import { bindGlobalShortcut } from "./shortcut";

describe("@11anything/electron", () => {
  it("throws when the global shortcut cannot be registered", () => {
    expect(() =>
      bindGlobalShortcut({
        app: {
          isReady: () => true,
          on: vi.fn(),
          removeListener: vi.fn()
        },
        globalShortcut: {
          register: vi.fn(() => false),
          unregister: vi.fn()
        },
        open: vi.fn()
      })
    ).toThrow("Failed to register global shortcut");
  });

  it("replaces an existing IPC handler when installing the window bridge twice", () => {
    const handlers = new Map<string, () => unknown>();
    const ipcMain = {
      handle: vi.fn((channel: string, listener: () => unknown) => {
        if (handlers.has(channel)) {
          throw new Error(`Handler already registered for ${channel}`);
        }
        handlers.set(channel, listener);
      }),
      removeHandler: vi.fn((channel: string) => {
        handlers.delete(channel);
      })
    };
    const browserWindow = {
      focus: vi.fn(),
      show: vi.fn(),
      restore: vi.fn(),
      isMinimized: vi.fn(() => false),
      webContents: {
        send: vi.fn()
      }
    };

    expect(() =>
      createWindowActionBridge({ browserWindow, ipcMain })
    ).not.toThrow();
    expect(() =>
      createWindowActionBridge({ browserWindow, ipcMain })
    ).not.toThrow();
    expect(ipcMain.removeHandler).toHaveBeenCalledWith("11anything:open:focus");
  });
});
