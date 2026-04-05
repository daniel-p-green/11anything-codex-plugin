import type { SupportedHost } from "../scaffold-diagnostics.ts";
import { electronHostAdapter } from "./electron.ts";
import { nextHostAdapter } from "./next.ts";
import { viteHostAdapter } from "./vite.ts";
import type { HostAdapter } from "./types.ts";

const hostAdapters = [nextHostAdapter, viteHostAdapter, electronHostAdapter] as const;

export function getHostAdapter(host: SupportedHost): HostAdapter {
  const adapter = hostAdapters.find((candidate) => candidate.host === host);
  if (!adapter) {
    throw new Error(`Missing host adapter for ${host}.`);
  }

  return adapter;
}
