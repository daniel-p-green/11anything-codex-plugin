import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const cliPath = fileURLToPath(new URL("./scaffold-11anything.ts", import.meta.url));
const wrapperPath = fileURLToPath(import.meta.url);

function run() {
  const child = spawn(
    process.execPath,
    ["--no-warnings", "--experimental-strip-types", cliPath, ...process.argv.slice(2)],
    {
      stdio: "inherit"
    }
  );

  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }

    process.exitCode = code ?? 1;
  });
}

if (process.argv[1] === wrapperPath) {
  run();
}
