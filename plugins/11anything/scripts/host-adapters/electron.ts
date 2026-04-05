import { readFile } from "node:fs/promises";
import path from "node:path";
import type { DoctorCheck } from "../scaffold-diagnostics.ts";
import { exists } from "./shared.ts";
import type { HostAdapter, ScaffoldAdapterContext } from "./types.ts";
import { scaffoldViteRenderer, viteHostAdapter } from "./vite.ts";

function electronBridgeSource(): string {
  return `import type { BrowserWindow } from "electron";
import {
  bindGlobalShortcut,
  createWindowActionBridge
} from "@11anything/electron";

export function install11anything(mainWindow: BrowserWindow) {
  const bridge = createWindowActionBridge({ browserWindow: mainWindow });
  const shortcut = bindGlobalShortcut({
    open: () => {
      bridge.focus();
    }
  });

  return { bridge, shortcut };
}
`;
}

async function diagnoseMain(cwd: string): Promise<DoctorCheck> {
  const relativePath = "electron/main.ts";
  const absolutePath = path.join(cwd, relativePath);

  if (!(await exists(absolutePath))) {
    return {
      id: "electron-main",
      status: "fail",
      summary: `Could not find ${relativePath}.`,
      fix: `Add ${relativePath} for a supported Electron React host.`
    };
  }

  const source = await readFile(absolutePath, "utf8");
  if (!/mainWindow\s*=\s*new BrowserWindow\([\s\S]*?\);\n?/.test(source)) {
    return {
      id: "electron-main",
      status: "fail",
      summary: `Could not find a safe insertion point in ${relativePath}.`,
      fix: `Assign the BrowserWindow instance to mainWindow in ${relativePath}.`
    };
  }

  return {
    id: "electron-main",
    status: "pass",
    summary: `Found ${relativePath} with a safe BrowserWindow insertion point.`
  };
}

async function diagnosePreload(cwd: string): Promise<DoctorCheck> {
  const relativePath = "electron/preload.ts";
  const absolutePath = path.join(cwd, relativePath);

  if (!(await exists(absolutePath))) {
    return {
      id: "electron-preload",
      status: "fail",
      summary: `Could not find ${relativePath}.`,
      fix: `Add ${relativePath} for a supported Electron React host.`
    };
  }

  return {
    id: "electron-preload",
    status: "pass",
    summary: `Found ${relativePath}.`
  };
}

export const electronHostAdapter: HostAdapter = {
  host: "electron-react",
  async diagnose(cwd) {
    return [
      { id: "next-layout", status: "skip", summary: "Skipped Next.js layout checks for the detected Electron host." },
      ...(await viteHostAdapter.diagnose(cwd)).filter(
        (check) => check.id === "vite-root" || check.id === "component-dir"
      ),
      await diagnoseMain(cwd),
      await diagnosePreload(cwd)
    ];
  },
  async scaffold(context: ScaffoldAdapterContext) {
    const { cwd, pkg, notes, mutations, helpers } = context;
    helpers.addDependency(pkg, "dependencies", "@11anything/core");
    helpers.addDependency(pkg, "dependencies", "@11anything/react");
    helpers.addDependency(pkg, "dependencies", "@11anything/electron");

    await scaffoldViteRenderer(context, "Electron");

    const mainPath = path.join(cwd, "electron/main.ts");
    const preloadPath = path.join(cwd, "electron/preload.ts");

    if (!(await helpers.exists(mainPath))) {
      throw new Error("Could not find electron/main.ts for the Electron host.");
    }

    if (!(await helpers.exists(preloadPath))) {
      throw new Error("Could not find electron/preload.ts for the Electron host.");
    }

    await helpers.ensureFile(path.join(cwd, "electron/11anything.ts"), electronBridgeSource());

    const mainResult = await helpers.updateText(mainPath, (source) => {
      if (
        source.includes('import { install11anything } from "./11anything";') &&
        source.includes("install11anything(mainWindow)")
      ) {
        return { kind: "already-present" };
      }

      if (!/mainWindow\s*=\s*new BrowserWindow\([\s\S]*?\);\n/.test(source)) {
        return {
          kind: "insertion-point-missing",
          reason: "expected a mainWindow = new BrowserWindow(...) assignment in electron/main.ts"
        };
      }

      let nextSource = source;
      if (!nextSource.includes('import { install11anything } from "./11anything";')) {
        nextSource = `import { install11anything } from "./11anything";\n${nextSource}`;
      }

      if (!nextSource.includes("install11anything(mainWindow)")) {
        nextSource = nextSource.replace(
          /mainWindow\s*=\s*new BrowserWindow\([\s\S]*?\);\n/,
          (match) => `${match}install11anything(mainWindow);\n`
        );
      }

      if (!nextSource.includes("install11anything(mainWindow)")) {
        return {
          kind: "insertion-point-missing",
          reason: "failed to add install11anything(mainWindow) after BrowserWindow creation"
        };
      }

      return { kind: "updated", value: nextSource };
    });

    const preloadResult = await helpers.updateText(preloadPath, (source) => {
      if (source.includes('contextBridge.exposeInMainWorld("elevenAnything"')) {
        return { kind: "already-present" };
      }

      let nextSource = source;
      if (!nextSource.includes('import { contextBridge, ipcRenderer } from "electron";')) {
        nextSource = `import { contextBridge, ipcRenderer } from "electron";\n${nextSource}`;
      }

      nextSource = `${nextSource.trimEnd()}

contextBridge.exposeInMainWorld("elevenAnything", {
  onOpen(callback: () => void) {
    const listener = () => callback();
    ipcRenderer.on("11anything:open", listener);
    return () => ipcRenderer.removeListener("11anything:open", listener);
  },
  focus() {
    return ipcRenderer.invoke("11anything:open:focus");
  }
});
`;

      if (!nextSource.includes('contextBridge.exposeInMainWorld("elevenAnything"')) {
        return {
          kind: "insertion-point-missing",
          reason: "failed to append the elevenAnything preload bridge"
        };
      }

      return { kind: "updated", value: nextSource };
    });

    notes.push(
      mainResult === "already-present"
        ? "Electron shortcut wiring already present in electron/main.ts."
        : "Electron shortcut wiring added to electron/main.ts."
    );
    notes.push(
      preloadResult === "already-present"
        ? "Electron preload bridge already present in electron/preload.ts."
        : "Electron preload bridge added to electron/preload.ts."
    );
    mutations.push(
      helpers.mutationSummary(
        "electron-main",
        mainResult === "already-present" ? "already-present" : "applied",
        "Applied Electron main-process wiring.",
        "Electron main-process wiring was already present."
      )
    );
    mutations.push(
      helpers.mutationSummary(
        "electron-preload",
        preloadResult === "already-present" ? "already-present" : "applied",
        "Applied Electron preload bridge wiring.",
        "Electron preload bridge wiring was already present."
      )
    );
  }
};
