import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { getHostAdapter } from "./host-adapters/index.ts";

export interface PackageJsonShape {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

export type SupportedHost = "next" | "vite-react" | "electron-react";
export type DoctorStatus = "supported" | "blocked" | "unsupported";
export type DoctorCheckStatus = "pass" | "fail" | "skip";
export type DoctorCheckId =
  | "package-json"
  | "host-detection"
  | "next-layout"
  | "vite-root"
  | "electron-main"
  | "electron-preload"
  | "component-dir";

export interface DoctorCheck {
  id: DoctorCheckId;
  status: DoctorCheckStatus;
  summary: string;
  fix?: string;
}

export interface DoctorResult {
  status: DoctorStatus;
  host: SupportedHost | null;
  checks: DoctorCheck[];
  summary: string;
}

export interface ComponentIntegrationDiagnosis {
  status: "supported" | "blocked" | "unsupported";
  host: SupportedHost | null;
  componentDirectory: string | null;
  componentDirectoryCandidates: string[];
  summary: string;
}

async function exists(targetPath: string): Promise<boolean> {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

function getDeps(pkg: PackageJsonShape): Record<string, string> {
  return {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {})
  };
}

export function detectHost(pkg: PackageJsonShape): SupportedHost {
  const deps = getDeps(pkg);

  if (deps.next) {
    return "next";
  }

  if (deps.electron && deps.react) {
    return "electron-react";
  }

  if ((deps.vite || pkg.devDependencies?.vite) && deps.react) {
    return "vite-react";
  }

  throw new Error(
    "Unsupported host app. Expected Next.js, Vite React, or Electron React."
  );
}

function pass(id: DoctorCheckId, summary: string): DoctorCheck {
  return { id, status: "pass", summary };
}

function fail(id: DoctorCheckId, summary: string, fix: string): DoctorCheck {
  return { id, status: "fail", summary, fix };
}

function skip(id: DoctorCheckId, summary: string): DoctorCheck {
  return { id, status: "skip", summary };
}

async function readPackageJson(
  cwd: string
): Promise<
  | { status: "pass"; pkg: PackageJsonShape; checks: DoctorCheck[] }
  | { status: "unsupported" | "blocked"; checks: DoctorCheck[]; summary: string }
> {
  const packageJsonPath = path.join(cwd, "package.json");
  if (!(await exists(packageJsonPath))) {
    return {
      status: "unsupported",
      summary: "Unsupported host: could not find package.json.",
      checks: [
        fail(
          "package-json",
          "Could not find package.json in the target directory.",
          "Run doctor from an app root that contains package.json."
        ),
        skip("host-detection", "Skipped host detection because package.json is missing."),
        skip("next-layout", "Skipped Next.js checks because no supported host was detected."),
        skip("vite-root", "Skipped Vite checks because no supported host was detected."),
        skip("electron-main", "Skipped Electron checks because no supported host was detected."),
        skip(
          "electron-preload",
          "Skipped Electron preload checks because no supported host was detected."
        ),
        skip(
          "component-dir",
          "Skipped component directory checks because no supported host was detected."
        )
      ]
    };
  }

  try {
    const pkg = JSON.parse(await readFile(packageJsonPath, "utf8")) as PackageJsonShape;
    return {
      status: "pass",
      pkg,
      checks: [pass("package-json", "Found a readable package.json.")]
    };
  } catch {
    return {
      status: "blocked",
      summary: "Blocked: package.json exists but could not be parsed.",
      checks: [
        fail(
          "package-json",
          "Found package.json but could not parse it as JSON.",
          "Fix package.json so the doctor can inspect the app."
        ),
        skip("host-detection", "Skipped host detection because package.json is invalid."),
        skip("next-layout", "Skipped Next.js checks because host detection did not complete."),
        skip("vite-root", "Skipped Vite checks because host detection did not complete."),
        skip("electron-main", "Skipped Electron checks because host detection did not complete."),
        skip(
          "electron-preload",
          "Skipped Electron preload checks because host detection did not complete."
        ),
        skip(
          "component-dir",
          "Skipped component directory checks because host detection did not complete."
        )
      ]
    };
  }
}

export async function findSupportedComponentDirectory(
  cwd: string,
  host: SupportedHost
): Promise<{
  directory: string | null;
  candidates: string[];
}> {
  const candidates =
    host === "next"
      ? [path.join(cwd, "components/ui"), path.join(cwd, "src/components/ui")]
      : [path.join(cwd, "src/components/ui"), path.join(cwd, "components/ui")];

  for (const candidate of candidates) {
    if (await exists(candidate)) {
      return { directory: candidate, candidates };
    }
  }

  return { directory: null, candidates };
}

function summarize(status: DoctorStatus, host: SupportedHost | null): string {
  if (status === "supported") {
    return `11anything doctor: supported for ${host}.`;
  }
  if (status === "blocked") {
    return `11anything doctor: blocked for ${host}.`;
  }
  return "11anything doctor: unsupported host.";
}

export function doctorExitCode(result: DoctorResult): number {
  if (result.status === "supported") {
    return 0;
  }
  if (result.status === "blocked") {
    return 1;
  }
  return 2;
}

export function formatDoctorResult(result: DoctorResult): string[] {
  const lines = [result.summary];

  for (const check of result.checks) {
    const prefix = check.status.toUpperCase();
    lines.push(`- ${prefix} ${check.id}: ${check.summary}`);
  }

  if (result.status !== "supported") {
    const nextFix = result.checks.find((check) => check.status === "fail")?.fix;
    if (nextFix) {
      lines.push(`Next step: ${nextFix}`);
    }
  }

  return lines;
}

export async function doctor11anything(
  cwd: string,
  { includeComponentDirectory = true }: { includeComponentDirectory?: boolean } = {}
): Promise<DoctorResult> {
  const packageJson = await readPackageJson(cwd);
  if (packageJson.status !== "pass") {
    return {
      status: packageJson.status,
      host: null,
      checks: packageJson.checks,
      summary: packageJson.summary
    };
  }

  const checks = [...packageJson.checks];
  let host: SupportedHost | null = null;

  try {
    host = detectHost(packageJson.pkg);
    checks.push(pass("host-detection", `Detected supported host ${host}.`));
  } catch {
    checks.push(
      fail(
        "host-detection",
        "Could not detect a supported host from package.json.",
        "Use a Next App Router, Vite React, or Electron React app."
      )
    );
  }

  if (!host) {
    checks.push(skip("next-layout", "Skipped Next.js layout checks for an unsupported host."));
    checks.push(skip("vite-root", "Skipped Vite root checks for an unsupported host."));
    checks.push(skip("electron-main", "Skipped Electron main checks for an unsupported host."));
    checks.push(
      skip("electron-preload", "Skipped Electron preload checks for an unsupported host.")
    );
    checks.push(
      skip("component-dir", "Skipped component directory checks for an unsupported host.")
    );

    return {
      status: "unsupported",
      host: null,
      checks,
      summary: summarize("unsupported", null)
    };
  }
  const adapterChecks = await getHostAdapter(host).diagnose(cwd);
  checks.push(
    ...adapterChecks.map((check) =>
      !includeComponentDirectory && check.id === "component-dir"
        ? skip(
            "component-dir",
            "Skipped component directory checks because scaffolding does not require ElevenLabs UI starters."
          )
        : check
    )
  );

  const status = checks.some((check) => check.status === "fail") ? "blocked" : "supported";

  return {
    status,
    host,
    checks,
    summary: summarize(status, host)
  };
}

export async function diagnoseComponentIntegration(
  cwd: string
): Promise<ComponentIntegrationDiagnosis> {
  const packageJson = await readPackageJson(cwd);
  if (packageJson.status !== "pass") {
    return {
      status: packageJson.status === "unsupported" ? "unsupported" : "blocked",
      host: null,
      componentDirectory: null,
      componentDirectoryCandidates: [],
      summary: packageJson.summary
    };
  }

  let host: SupportedHost | null = null;
  try {
    host = detectHost(packageJson.pkg);
  } catch {
    return {
      status: "unsupported",
      host: null,
      componentDirectory: null,
      componentDirectoryCandidates: [],
      summary: "No supported host detected for local ElevenLabs UI starter scaffolding."
    };
  }

  const { directory, candidates } = await findSupportedComponentDirectory(cwd, host);
  if (!directory) {
    return {
      status: "blocked",
      host,
      componentDirectory: null,
      componentDirectoryCandidates: candidates,
      summary:
        "Blocked: could not detect a supported ElevenLabs UI component directory for the host."
    };
  }

  return {
    status: "supported",
    host,
    componentDirectory: directory,
    componentDirectoryCandidates: candidates,
    summary: `Detected supported host ${host} with a compatible component directory.`
  };
}
