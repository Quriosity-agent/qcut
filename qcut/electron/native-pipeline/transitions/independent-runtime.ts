import { createHash } from "node:crypto";
import { constants } from "node:fs";
import {
	access,
	mkdir,
	mkdtemp,
	readFile,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { getFFmpegPath, getFFprobePath } from "../../ffmpeg/paths.js";
import { runProcess } from "./transition-media.js";

export const MOVE_LEFT = {
	id: "move-left",
	name: "Quint Move Left",
	localizedName: "左移",
	defaultDuration: 1,
} as const;

// Only use sources from the checkout containing this CLI, never the caller's cwd.
const root = path.resolve(__dirname, "../../..");
const directory = path.join(root, "research", "independent-transitions");
const flags = ["-std=c++20", "-O3", "-Wall", "-Wextra"];
const sources = ["transition-cli.cpp", "move-left.hpp"].map((file) =>
	path.join(directory, file)
);

export async function prepareIndependentRuntime({
	signal,
}: {
	signal?: AbortSignal;
} = {}) {
	signal?.throwIfAborted();
	const contents = await Promise.all(
		sources.map((file) => readFile(file))
	).catch((error: unknown) => {
		throw new Error(
			"Independent transitions require the research checkout. Run bun run qcut from the source tree.",
			{ cause: error }
		);
	});
	const hash = createHash("sha256").update(
		JSON.stringify([process.platform, process.arch, flags])
	);
	for (const data of contents) hash.update(data);
	const cache = path.join(root, "node_modules", ".cache", "qcut-transitions");
	const binary = path.join(cache, hash.digest("hex"));
	try {
		await access(binary, constants.X_OK);
		return { binary, compiled: false };
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
	}

	await mkdir(cache, { recursive: true });
	const work = await mkdtemp(path.join(cache, "build-"));
	try {
		const candidate = path.join(work, "render");
		await runProcess({
			command: "c++",
			args: [...flags, sources[0], "-o", candidate],
			signal,
		});
		signal?.throwIfAborted();
		await rename(candidate, binary);
		return { binary, compiled: true };
	} finally {
		await rm(work, { recursive: true, force: true });
	}
}

interface RawPair {
	inputA: string;
	inputB: string;
	output: string;
	width: number;
	height: number;
	frames: number;
}

export function renderIndependentFrames({
	binary,
	inputA,
	inputB,
	output,
	width,
	height,
	frames,
	signal,
}: RawPair & { binary: string; signal?: AbortSignal }) {
	return runProcess({
		command: binary,
		args: [
			"--preset",
			MOVE_LEFT.id,
			"--input-a",
			inputA,
			"--input-b",
			inputB,
			"--output",
			output,
			"--width",
			String(width),
			"--height",
			String(height),
			"--frames",
			String(frames),
		],
		signal,
	});
}

export async function inspectIndependentRuntime() {
	const { binary, compiled } = await prepareIndependentRuntime();
	const dir = await mkdtemp(path.join(os.tmpdir(), "qcut-left-check-"));
	try {
		const inputA = path.join(dir, "a.rgba");
		const inputB = path.join(dir, "b.rgba");
		const output = path.join(dir, "out.rgba");
		const a = Buffer.from([1, 2, 3, 255, 4, 5, 6, 255]);
		const b = Buffer.from([7, 8, 9, 255, 10, 11, 12, 255]);
		const tools = [getFFmpegPath(), await getFFprobePath()];
		await Promise.all(
			tools.map((command) => runProcess({ command, args: ["-version"] }))
		);
		await writeFile(inputA, a);
		await writeFile(inputB, Buffer.concat([b, b]));
		await renderIndependentFrames({
			binary,
			inputA,
			inputB,
			output,
			width: 2,
			height: 1,
			frames: 3,
		});
		const expected = Buffer.concat([a, a.subarray(4), b.subarray(0, 4), b]);
		if (!(await readFile(output)).equals(expected)) {
			throw new Error("Independent move-left pixel check failed.");
		}
		return {
			backend: "independent",
			state: "ready",
			presetId: MOVE_LEFT.id,
			compiled,
			verifiedFrames: 3,
		};
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}
