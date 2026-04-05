import type {
  DoctorCheck,
  PackageJsonShape,
  SupportedHost
} from "../scaffold-diagnostics.ts";

export interface RewriteOutcomeUpdated {
  kind: "updated";
  value: string;
}

export interface RewriteOutcomeAlreadyPresent {
  kind: "already-present";
}

export interface RewriteOutcomeMissing {
  kind: "insertion-point-missing";
  reason: string;
}

export type RewriteOutcome =
  | RewriteOutcomeUpdated
  | RewriteOutcomeAlreadyPresent
  | RewriteOutcomeMissing;

export interface AdapterHelpers {
  addDependency: (
    pkg: PackageJsonShape,
    field: "dependencies" | "devDependencies",
    name: string,
    version?: string
  ) => void;
  ensureFile: (filePath: string, content: string) => Promise<void>;
  exists: (targetPath: string) => Promise<boolean>;
  mutationSummary: (
    id: string,
    outcome: "applied" | "already-present",
    appliedSummary: string,
    alreadyPresentSummary: string
  ) => HostMutationResult;
  updateText: (
    filePath: string,
    mutate: (current: string) => RewriteOutcome
  ) => Promise<"applied" | "already-present" | false>;
}

export interface ScaffoldAdapterContext {
  cwd: string;
  pkg: PackageJsonShape;
  notes: string[];
  mutations: HostMutationResult[];
  helpers: AdapterHelpers;
}

export interface HostMutationResult {
  id: string;
  outcome: "applied" | "already-present";
  summary: string;
}

export interface HostAdapter {
  host: SupportedHost;
  diagnose: (cwd: string) => Promise<DoctorCheck[]>;
  scaffold: (context: ScaffoldAdapterContext) => Promise<void>;
}
