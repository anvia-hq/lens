import process from "node:process";

// Windows installs pnpm as a .cmd shim, which Node can only launch through cmd.exe.
// Arguments are not escaped for cmd.exe, so pass only fixed, trusted values.
export function pnpmCommand(args) {
  return process.platform === "win32"
    ? ["cmd.exe", ["/d", "/s", "/c", "pnpm", ...args]]
    : ["pnpm", args];
}
