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
});
