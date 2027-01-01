import { createHash } from "node:crypto";
import { constants } from "node:fs";
import {
	access,
	mkdir,
	readdir,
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

import {
	withAvailableMedia,
	STANDARD_LAB_PRESETS,
	beginStandardCheck,
	localOptionalIds,
	syncRendererMediaPresets,
	MOVE_LEFT,
	PAGE_TURN,
	type IndependentPreset,
} from "./independent-presets.js";
export { MOVE_LEFT };
export const TRANSITION_HOST = "qcut-transition-host";

// Source and tsc output are rooted in qcut/ and qcut/dist/ respectively.
const moduleRoot = path.resolve(__dirname, "../../..");
const root =
	path.basename(moduleRoot) === "dist" ? path.dirname(moduleRoot) : moduleRoot;
const directory = path.join(root, "research", "independent-transitions");
const useMetal = process.platform === "darwin";
const sources = [
	"transition-cli.cpp",
	...(useMetal
		? [
				"noise-sine.mm",
				"smoke-metal.mm",
				"circle-split-metal.mm",
				"band-slide-metal.mm",
				"ae-directional-metal.mm",
				"complex-blur-metal.mm",
				"channel-blur-metal.mm",
				"bloom-tiles-metal.mm",
				"lens-effect-metal.mm",
				"pivot-shake-metal.mm",
				"shake-zoom-metal.mm",
				"ae-window-metal.mm",
				"ae-motion-metal.mm",
				"ae-slide-chain-metal.mm",
				"sequence-star-metal.mm",
				"sequence-convergence-metal.mm",
				"ae-aperture-metal.mm",
				"ae-twist-metal.mm",
				"ae-glow-metal.mm",
				"ae-electric-metal.mm",
				"ae-fxaa-metal.mm",
				"bokeh-metal.mm",
				"projected-metal.mm",
				"box-raster.mm",
				"peel-raster.mm",
				"page-turn-metal.mm",
				"spin-blur-metal.mm",
				"radial-metal.mm",
				"motion-sweep-metal.mm",
				"particle-metal.mm",
			]
		: []),
];
const flags = [
	"-std=c++20",
	"-O3",
	"-Wall",
	"-Wextra",
	...(useMetal
		? [
				"-DQCUT_METAL_SINE",
				"-DQCUT_METAL_SMOKE",
				"-DQCUT_METAL_CIRCLE",
				"-DQCUT_METAL_BANDS",
				"-DQCUT_METAL_DIRECTIONAL",
				"-DQCUT_METAL_APERTURE",
				"-DQCUT_METAL_CHANNEL_BLUR",
				"-DQCUT_METAL_BLOOM_TILES",
				"-DQCUT_METAL_LENS",
				"-DQCUT_METAL_PIVOT_SHAKE",
				"-DQCUT_METAL_SHAKE_ZOOM",
				"-DQCUT_METAL_AE_WINDOW",
				"-DQCUT_METAL_AE_MOTION",
				"-DQCUT_METAL_SLIDE_CHAIN",
				"-DQCUT_METAL_SEQUENCE_STAR",
				"-DQCUT_METAL_CONVERGENCE",
				"-DQCUT_METAL_AE_APERTURE",
				"-DQCUT_METAL_AE_TWIST",
				"-DQCUT_METAL_AE_GLOW",
				"-DQCUT_METAL_AE_ELECTRIC",
				"-DQCUT_METAL_FXAA",
				"-DQCUT_METAL_BOKEH",
				"-DQCUT_METAL_PROJECTED",
				"-DQCUT_METAL_BOX",
				"-DQCUT_METAL_PEEL",
				"-DQCUT_METAL_PAGE",
				"-DQCUT_METAL_SPIN_BLUR",
				"-DQCUT_METAL_RADIAL",
				"-DQCUT_METAL_MOTION_SWEEP",
				"-DQCUT_METAL_PARTICLES",
				"-DQCUT_AE_MEDIA",
				"-lz",
				"-fobjc-arc",
				"-framework",
				"Metal",
				"-framework",
				"Foundation",
			]
		: []),
];

export async function prepareIndependentRuntime({
	signal,
}: {
	signal?: AbortSignal;
} = {}) {
	signal?.throwIfAborted();
	const resources = process.resourcesPath;
	if (
		resources &&
		(path.basename(root) === "app.asar" || path.basename(root) === "app")
	) {
		const binary = path.join(resources, "bin", TRANSITION_HOST);
		await access(binary, constants.X_OK).catch((cause: unknown) => {
			throw new Error(
				"The bundled QCut transition renderer is missing or not executable.",
				{ cause }
			);
		});
		return { binary, compiled: false };
	}
	const entries = sources.map((file) => path.join(directory, file));
	const contents = await readdir(directory)
		.then((files) => {
			const headers = files.filter((file) => file.endsWith(".hpp")).sort();
			return Promise.all(
				[...sources, ...headers].map(async (file) => ({
					file,
					data: await readFile(path.join(directory, file)),
				}))
			);
		})
		.catch((error: unknown) => {
			throw new Error(
				"Independent transition sources are missing from this QCut checkout.",
				{ cause: error }
			);
		});
	const hash = createHash("sha256").update(
		JSON.stringify([process.platform, process.arch, flags])
	);
	for (const { file, data } of contents)
		hash.update(JSON.stringify([file, data.length])).update(data);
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
			args: [...flags, ...entries, "-o", candidate],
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
	preset?: IndependentPreset;
	inputA: string;
	inputB: string;
	output: string;
	width: number;
	height: number;
	frames: number;
}

export function renderIndependentFrames({
	preset = MOVE_LEFT,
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
			preset.id,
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

async function probeCatalog({
	binary,
	signal,
	standardOnly = false,
}: {
	binary: string;
	signal?: AbortSignal;
	standardOnly?: boolean;
}) {
	const select = ({ nativeIds }: { nativeIds: readonly string[] }) => {
		const installed = withAvailableMedia({ nativeIds });
		if (!standardOnly) return installed;
		const standardIds = new Set(
			STANDARD_LAB_PRESETS.map(({ nativeId }) => nativeId)
		);
		return installed.filter(({ nativeId }) => standardIds.has(nativeId));
	};
	const candidates = select({ nativeIds: localOptionalIds() });
	const check = ({ presets }: { presets: readonly IndependentPreset[] }) =>
		runProcess({
			command: binary,
			signal,
			args: ["--check-presets", ...presets.map(({ id }) => id)],
		});
	try {
		await check({ presets: candidates });
		return { valid: candidates, unavailablePresets: [] };
	} catch (error) {
		signal?.throwIfAborted();
		// Isolate missing GPU support or corrupt packs without spawning one host per installed preset.
		const required = select({ nativeIds: [] });
		const optional = candidates.slice(required.length);
		if (!optional.length) throw error;
		await check({ presets: required });
		const inspectGroup = async ({
			presets,
		}: {
			presets: readonly IndependentPreset[];
		}): Promise<string[]> => {
			try {
				await check({ presets });
				return [];
			} catch {
				signal?.throwIfAborted();
				if (presets.length === 1) return [presets[0].id];
				const middle = Math.floor(presets.length / 2);
				const first = await inspectGroup({ presets: presets.slice(0, middle) });
				const second = await inspectGroup({ presets: presets.slice(middle) });
				return [...first, ...second];
			}
		};
		const unavailablePresets = await inspectGroup({ presets: optional });
		if (!unavailablePresets.length) throw error;
		return {
			valid: candidates.filter(({ id }) => !unavailablePresets.includes(id)),
			unavailablePresets,
		};
	}
}

// Full validation may read gigabytes of local textures before a single card is enabled.
// Preview and export in this process follow the result as soon as it is known.
export async function verifyStandardTransitionIds({
	signal,
}: {
	signal?: AbortSignal;
} = {}) {
	const finishCheck = beginStandardCheck();
	const { binary } = await prepareIndependentRuntime({ signal });
	const { valid } = await probeCatalog({ binary, signal, standardOnly: true });
	signal?.throwIfAborted();
	return finishCheck({ nativeIds: valid.map(({ nativeId }) => nativeId) });
}

export async function inspectIndependentRuntime({
	signal,
}: {
	signal?: AbortSignal;
} = {}) {
	const { binary, compiled } = await prepareIndependentRuntime({ signal });
	const dir = await mkdtemp(path.join(os.tmpdir(), "qcut-left-check-"));
	try {
		const inputA = path.join(dir, "a.rgba");
		const inputB = path.join(dir, "b.rgba");
		const output = path.join(dir, "out.rgba");
		const pageOutput = path.join(dir, "page.rgba");
		const a = Buffer.from([1, 2, 3, 255, 4, 5, 6, 255]);
		const b = Buffer.from([7, 8, 9, 255, 10, 11, 12, 255]);
		const tools = [getFFmpegPath(), await getFFprobePath()];
		await Promise.all(
			tools.map((command) =>
				runProcess({ command, signal, args: ["-version"] })
			)
		);
		await writeFile(inputA, a);
		await writeFile(inputB, Buffer.concat([b, b]));
		const { valid, unavailablePresets } = await probeCatalog({
			binary,
			signal,
		});
		const settings = {
			binary,
			signal,
			inputA,
			inputB,
			width: 2,
			height: 1,
			frames: 3,
		};
		await renderIndependentFrames({ ...settings, preset: MOVE_LEFT, output });
		const expected = Buffer.concat([a, a.subarray(4), b.subarray(0, 4), b]);
		if (!(await readFile(output)).equals(expected)) {
			throw new Error("Independent move-left pixel check failed.");
		}
		await renderIndependentFrames({
			...settings,
			preset: PAGE_TURN,
			output: pageOutput,
		});
		const page = await readFile(pageOutput);
		// The first center pixel shows the gray paper back, the second reveals B.
		if (
			page.length !== expected.length ||
			!page.subarray(0, 8).equals(a) ||
			!page.subarray(16).equals(b) ||
			!page.subarray(12, 16).equals(b.subarray(4)) ||
			Math.abs(page[8] - 182) > 1 ||
			page[8] !== page[9] ||
			page[9] !== page[10] ||
			page[11] !== 255
		) {
			throw new Error("Independent page-turn pixel check failed.");
		}
		syncRendererMediaPresets({
			nativeIds: valid.map(({ nativeId }) => nativeId),
		});
		return {
			backend: "independent",
			state: "ready",
			presetId: MOVE_LEFT.id,
			compiled,
			verifiedFrames: 3,
			verifiedPresets: valid.map(({ id }) => id),
			unavailablePresets,
		};
	} finally {
		await rm(dir, { recursive: true, force: true });
	}
}
