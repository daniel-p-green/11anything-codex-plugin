import { readFile } from "node:fs/promises";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dirname, "../../..");

async function readJson(relativePath: string): Promise<any> {
  const absolutePath = path.join(repoRoot, relativePath);
  return JSON.parse(await readFile(absolutePath, "utf8"));
}

describe("repo contracts", () => {
  it("publishes built type declarations instead of TypeScript source", async () => {
    const packageFiles = [
      "packages/core/package.json",
      "packages/react/package.json",
      "packages/electron/package.json"
    ];

    const packages = await Promise.all(packageFiles.map((file) => readJson(file)));

    for (const pkg of packages) {
      expect(pkg.types).toBe("./dist/index.d.ts");
      expect(pkg.exports["."].types).toBe("./dist/index.d.ts");
      expect(pkg.files).toEqual(["dist"]);
    }
  });

  it("keeps README links repo-portable", async () => {
    const readme = await readFile(path.join(repoRoot, "README.md"), "utf8");
    expect(readme).not.toContain("/Users/danielgreen/");
  });

  it("positions 11anything as voice UI for supported React apps", async () => {
    const [readme, pluginManifest, skill] = await Promise.all([
      readFile(path.join(repoRoot, "README.md"), "utf8"),
      readJson("plugins/11anything/.codex-plugin/plugin.json"),
      readFile(
        path.join(repoRoot, "plugins/11anything/skills/add-voice-control/SKILL.md"),
        "utf8"
      )
    ]);

    expect(readme).toContain("voice UI for supported React apps");
    expect(readme).toContain("supported hosts: Next App Router, Vite React, Electron React");
    expect(readme).not.toContain("React web and Electron apps");

    expect(pluginManifest.description).toContain("supported React apps");
    expect(pluginManifest.interface.shortDescription).toContain("supported React apps");
    expect(pluginManifest.interface.longDescription).toContain("supported React apps");

    expect(skill).toContain("voice UI for supported React apps");
    expect(skill).toContain("fails fast with explicit diagnostics");
  });

  it("keeps the repo identity aligned across agent and product docs", async () => {
    const docFiles = [
      "AGENTS.md",
      "docs/discovery/idea-brief.md",
      "docs/engineering/test-strategy.md",
      "docs/product/jtbd.md",
      "docs/product/prd.md",
      "docs/product/use-cases.md"
    ];

    const docs = await Promise.all(
      docFiles.map(async (file) => ({
        file,
        contents: await readFile(path.join(repoRoot, file), "utf8")
      }))
    );

    for (const doc of docs) {
      expect(doc.contents).toContain("11anything-codex-plugin");
      expect(doc.contents).not.toContain("descript-codex-plugin");
    }
  });
});
