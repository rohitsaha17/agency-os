/**
 * Prints a password hash for PLATFORM_OPERATOR_PASSWORD_HASH.
 *
 *   npm run hash-password
 *
 * The password is typed at a hidden prompt and never echoed, stored or logged;
 * only the scrypt hash is printed. Paste that into the deployment's env vars.
 */
import { hashPassword, validatePassword } from "../lib/password";

function ask(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    const stdin = process.stdin;
    process.stdout.write(prompt);
    let value = "";
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode?.(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(value);
          return;
        }
        if (c === "\u0003") process.exit(1); // Ctrl-C
        if (c === "\u007f") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });
}

(async () => {
  const pw = await ask("Operator password (hidden): ");
  const problem = validatePassword(pw);
  if (problem) { console.error(problem); process.exit(1); }
  if (pw.length < 12) { console.error("Use at least 12 characters for the operator account."); process.exit(1); }
  const again = await ask("Again: ");
  if (pw !== again) { console.error("Passwords do not match."); process.exit(1); }
  // Colons instead of `$` so no env loader tries to expand it.
  console.log("\nPLATFORM_OPERATOR_PASSWORD_HASH=" + hashPassword(pw).split("$").join(":"));
})();
