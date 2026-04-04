import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@11anything/core": path.resolve(__dirname, "packages/core/src/index.ts"),
      "@11anything/react": path.resolve(__dirname, "packages/react/src/index.ts"),
      "@11anything/electron": path.resolve(
        __dirname,
        "packages/electron/src/index.ts"
      )
    }
  },
  test: {
    environment: "node",
    globals: true,
    include: [
      "packages/**/*.test.ts",
      "packages/**/*.test.tsx",
      "plugins/**/*.test.ts"
    ],
    setupFiles: ["./vitest.setup.ts"]
  }
});
