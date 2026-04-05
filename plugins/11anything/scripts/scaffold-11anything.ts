import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  createElevenLabsUiInstallPlan,
  ELEVENLABS_UI_COMPONENTS,
  type ElevenLabsUiInstaller
} from "./elevenlabs-ui.ts";
import { getHostAdapter } from "./host-adapters/index.ts";
import { exists } from "./host-adapters/shared.ts";
import {
  planElevenLabsUiIntegrations,
} from "./elevenlabs-ui-integrations.ts";
import {
  detectHost,
  diagnoseComponentIntegration,
  doctor11anything,
  doctorExitCode,
  formatDoctorResult,
  type DoctorResult,
  type SupportedHost,
  type PackageJsonShape
} from "./scaffold-diagnostics.ts";

const PACKAGE_VERSION = "^0.1.0";

type RewriteOutcome =
  | { kind: "updated"; value: string }
  | { kind: "already-present" }
  | { kind: "insertion-point-missing"; reason: string };

type MutationOutcome = "applied" | "already-present";

export interface MutationResult {
  id: string;
  outcome: MutationOutcome;
  summary: string;
}

export interface ScaffoldResult {
  status: "supported";
  host: SupportedHost;
  mutations: MutationResult[];
  notes: string[];
}

export interface InstallResult {
  status: "supported" | "unsupported";
  installer: ElevenLabsUiInstaller;
  host: SupportedHost | null;
  components: string[];
  commands: string[];
  integrationFiles: string[];
  notes: string[];
}

export { ELEVENLABS_UI_COMPONENTS };
export { doctor11anything } from "./scaffold-diagnostics.ts";

function runCommand(command: string, cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const [file, ...args] = command.trim().split(/\s+/);
    if (!file) {
      reject(new Error("Cannot run an empty command."));
      return;
    }

    const child = spawn(file, args, {
      cwd,
      stdio: "inherit"
    });

    child.on("error", reject);
    child.on("exit", (code: number | null) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`Command failed: ${command}`));
    });
  });
}

function createInsertionPointError(filePath: string, reason: string): Error {
  return new Error(`Could not find a safe insertion point in ${filePath}: ${reason}`);
}

function ensureNamedImport(
  source: string,
  moduleName: string,
  names: readonly string[]
): string {
  const importPattern = new RegExp(
    `import\\s*\\{([^}]*)\\}\\s*from\\s*["']${moduleName}["'];?`
  );
  const match = source.match(importPattern);

  if (!match) {
    return `import { ${names.join(", ")} } from "${moduleName}";\n${source}`;
  }

  const existingNames = (match[1] ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const mergedNames = [...new Set([...existingNames, ...names])];

  return source.replace(
    match[0],
    `import { ${mergedNames.join(", ")} } from "${moduleName}";`
  );
}

async function readJson<T>(filePath: string): Promise<T> {
  return JSON.parse(await readFile(filePath, "utf8")) as T;
}

async function writeJson(filePath: string, payload: unknown): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

async function ensureFile(filePath: string, content: string): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, content);
}

async function updateText(
  filePath: string,
  mutate: (current: string) => RewriteOutcome
): Promise<"applied" | "already-present" | false> {
  const current = await readFile(filePath, "utf8");
  const result = mutate(current);
  if (result.kind === "insertion-point-missing") {
    throw createInsertionPointError(filePath, result.reason);
  }
  if (result.kind === "already-present") {
    return "already-present";
  }

  const next = result.value;
  if (next === current) {
    return false;
  }

  await writeFile(filePath, next);
  return "applied";
}

function mutationSummary(
  id: string,
  outcome: "applied" | "already-present",
  appliedSummary: string,
  alreadyPresentSummary: string
): MutationResult {
  return {
    id,
    outcome,
    summary: outcome === "already-present" ? alreadyPresentSummary : appliedSummary
  };
}

function addDependency(
  pkg: PackageJsonShape,
  field: "dependencies" | "devDependencies",
  name: string,
  version = PACKAGE_VERSION
): void {
  const next = { ...(pkg[field] ?? {}) };
  if (!next[name]) {
    next[name] = version;
  }
  pkg[field] = next;
}

function appendEnvBlock(current: string): string {
  const lines = current ? current.trimEnd().split("\n") : [];
  const wanted = [
    "NEXT_PUBLIC_ELEVENLABS_AGENT_ID=agent_demo",
    "VITE_ELEVENLABS_AGENT_ID=agent_demo",
    "ELEVENLABS_AGENT_ID=agent_demo",
    "ELEVENLABS_API_KEY="
  ];

  for (const line of wanted) {
    if (!lines.includes(line)) {
      lines.push(line);
    }
  }

  return `${lines.join("\n")}\n`;
}

export async function scaffold11anything(cwd: string): Promise<ScaffoldResult> {
  const diagnosis = await doctor11anything(cwd, {
    includeComponentDirectory: false
  });
  if (diagnosis.status !== "supported" || !diagnosis.host) {
    const firstFailure =
      diagnosis.checks.find((check) => check.status === "fail")?.summary ?? diagnosis.summary;
    throw new Error(firstFailure);
  }

  const packageJsonPath = path.join(cwd, "package.json");
  const pkg = await readJson<PackageJsonShape>(packageJsonPath);
  const host = diagnosis.host;
  const notes: string[] = [];
  const mutations: MutationResult[] = [];
  const adapter = getHostAdapter(host);

  await adapter.scaffold({
    cwd,
    pkg,
    notes,
    mutations,
    helpers: {
      addDependency,
      ensureFile,
      exists,
      mutationSummary,
      updateText
    }
  });

  const envPath = path.join(cwd, ".env.example");
  const envContents = (await exists(envPath)) ? await readFile(envPath, "utf8") : "";
  await ensureFile(envPath, appendEnvBlock(envContents));

  await writeJson(packageJsonPath, pkg);
  return { status: "supported", host, mutations, notes };
}

export async function installElevenLabsUiComponents(
  cwd: string,
  {
    components,
    installer = "elevenlabs",
    dryRun = false,
    execute = runCommand
  }: {
    components: readonly string[];
    installer?: ElevenLabsUiInstaller;
    dryRun?: boolean;
    execute?: (command: string, cwd: string) => Promise<void>;
  }
): Promise<InstallResult> {
  const packageJsonPath = path.join(cwd, "package.json");
  if (!(await exists(packageJsonPath))) {
    throw new Error(
      "Could not find package.json in the target directory for component installation."
    );
  }

  const plan = createElevenLabsUiInstallPlan({ components, installer });
  if (!dryRun) {
    for (const command of plan.commands) {
      await execute(command, cwd);
    }
  }

  let integrationFiles: string[] = [];
  let notes: string[] = [];
  const integrationDiagnosis = await diagnoseComponentIntegration(cwd);
  if (integrationDiagnosis.status === "blocked") {
    const expected = integrationDiagnosis.componentDirectoryCandidates
      .map((candidate) => path.relative(cwd, candidate))
      .join(", ");
    throw new Error(
      `Could not detect a supported ElevenLabs UI component directory. Expected one of: ${expected}.`
    );
  }

  if (integrationDiagnosis.status === "supported" && integrationDiagnosis.host) {
    const host = integrationDiagnosis.host;
    const integrationPlan = await planElevenLabsUiIntegrations(cwd, {
      host,
      components: plan.components
    });

    integrationFiles = integrationPlan.files.map((file) => file.relativePath);
    notes = integrationPlan.notes;

    if (!dryRun) {
      for (const file of integrationPlan.files) {
        await ensureFile(file.absolutePath, file.content);
      }
    }
  } else {
    notes = [
      "No supported host detected for local ElevenLabs UI starter scaffolding; installed component commands only."
    ];
  }

  return {
    status: integrationDiagnosis.status === "supported" ? "supported" : "unsupported",
    installer: plan.installer,
    host: integrationDiagnosis.host,
    components: plan.components.map((component) => component.slug),
    commands: plan.commands,
    integrationFiles,
    notes
  };
}

function readFlag(args: readonly string[], flag: string): string | undefined {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function withoutFlags(args: readonly string[]): string[] {
  const values = new Set(["--cwd", "--installer"]);
  const filtered: string[] = [];

  for (let index = 0; index < args.length; index += 1) {
    const value = args[index];
    if (!value) {
      continue;
    }
    if (value === "--dry-run") {
      continue;
    }
    if (value === "--json") {
      continue;
    }
    if (values.has(value)) {
      index += 1;
      continue;
    }
    filtered.push(value);
  }

  return filtered;
}

export async function runCli(
  argv = process.argv.slice(2),
  {
    stdout = (line: string) => console.log(line)
  }: {
    stdout?: (line: string) => void;
  } = {}
): Promise<number> {
  const cwd = path.resolve(readFlag(argv, "--cwd") ?? process.cwd());
  const installer = (readFlag(argv, "--installer") ?? "elevenlabs") as ElevenLabsUiInstaller;
  const dryRun = argv.includes("--dry-run");
  const json = argv.includes("--json");
  const command = withoutFlags(argv);

  if (command[0] === "doctor") {
    const result: DoctorResult = await doctor11anything(cwd);
    if (json) {
      stdout(JSON.stringify(result));
    } else {
      for (const line of formatDoctorResult(result)) {
        stdout(line);
      }
    }

    return doctorExitCode(result);
  }

  if (command[0] === "components" && command[1] === "add") {
    const result = await installElevenLabsUiComponents(cwd, {
      components: command.slice(2),
      dryRun,
      installer
    });

    if (dryRun) {
      stdout(
        `Planned ${result.components.length} ElevenLabs UI install command(s) using ${result.installer}.`
      );
    } else {
      stdout(
        `Installed ${result.components.length} ElevenLabs UI component(s) using ${result.installer}.`
      );
    }

    for (const entry of result.commands) {
      stdout(`- ${entry}`);
    }
    for (const file of result.integrationFiles) {
      stdout(`- scaffold ${file}`);
    }
    for (const note of result.notes) {
      stdout(`- note: ${note}`);
    }
    return 0;
  }

  const result = await scaffold11anything(cwd);
  stdout(`Scaffolded 11anything for ${result.host}.`);
  for (const note of result.notes) {
    stdout(`- ${note}`);
  }
  return 0;
}

export async function main(argv = process.argv.slice(2)): Promise<void> {
  const exitCode = await runCli(argv);
  if (exitCode !== 0) {
    process.exitCode = exitCode;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
