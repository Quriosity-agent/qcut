import { execFileSync } from "node:child_process";
import path from "node:path";
import { copyFile, rm } from "node:fs/promises";
import {
	compileJianyingTransitionBridge,
	JIANYING_TRANSITION_BRIDGE_FILE_NAME,
} from "../electron/jianying-transition/bridge-resolver.js";

import {
	prepareIndependentRuntime,
	TRANSITION_HOST,
} from "../electron/native-pipeline/transitions/independent-runtime.js";

if (process.platform !== "darwin") {
	console.log("Skipping Jianying transition bridge: macOS only.");
	process.exit(0);
}

const projectRoot = path.resolve(import.meta.dir, "..");
const outputPath = path.join(
	projectRoot,
	"electron",
	"resources",
	"bin",
	JIANYING_TRANSITION_BRIDGE_FILE_NAME
);

await rm(outputPath, { force: true });
await compileJianyingTransitionBridge({ projectRoot, outputPath });
console.log(`Staged Jianying transition bridge: ${outputPath}`);

const { binary } = await prepareIndependentRuntime();
const host = path.join(path.dirname(outputPath), TRANSITION_HOST);
await copyFile(binary, host);
console.log(`Staged independent QCut transitions: ${host}`);

execFileSync(
	"python3",
	[
		"-I",
		"-B",
		"-S",
		path.join(import.meta.dir, "stage_transition_graphs.py"),
		"--host",
		host,
	],
	{ stdio: "inherit" }
);
