// SPDX-License-Identifier: AGPL-3.0-only
// 執行 Next.js 的指令，並關閉它預設會送出的匿名使用統計。
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

process.env.NEXT_TELEMETRY_DISABLED = "1";

const bin = fileURLToPath(new URL("../node_modules/next/dist/bin/next", import.meta.url));
const child = spawn(process.execPath, [bin, ...process.argv.slice(2)], { stdio: "inherit" });
child.on("exit", (code, signal) => process.exit(code ?? (signal ? 1 : 0)));
