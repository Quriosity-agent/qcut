import { remap } from "./plate.js";
import { multipleFault } from "./layer-album-fault.js";
import { silverRain } from "./layer-album-rain.js";
import { filmMount, filmFlare } from "./layer-album-mount.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import {
	openLayerSession,
	layerSpeed,
	layerVideoClock,
	type LayerSession,
} from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { layerLayout } from "./layer-layout.js";
import { compositeLastLayer } from "./source-composite.js";
import { LAYER_ALBUM_PRESETS } from "./layer-album-presets.js";
import { earlyReel, signalPass } from "./layer-album-signal.js";
export type LumiAlbumKind = (typeof LAYER_ALBUM_PRESETS)[number]["kind"];
export function isLumiAlbum(kind: string): kind is LumiAlbumKind {
	return LAYER_ALBUM_PRESETS.some((p) => p.kind === kind);
}
export interface AlbumPlan {
	graph: LayerGraph;
	width: number;
	height: number;
	stages: readonly Buffer[];
	animation?: Buffer | null;
	values: LayerSession["values"];
}
function brokenSignal(plan: AlbumPlan) {
	const { stages, graph } = plan;
	const place = layerLayout(plan).place;
	const filtered = signalPass({
		...plan,
		source: 0,
		quality: () => 0.8,
		strength: 1.2,
		sharpen: 0.01,
		size: 5,
	});
	const dark = place({ id: 371, layer: -3 });
	const background = graph.blend({
		background: filtered,
		foreground: dark,
		mode: "darken",
	});
	const bright = place({ id: 341, layer: -2 });
	const foreground = graph.stage({
		source: fragment({ bytes: stages[8] }),
		inputs: { u_inputTexture: bright },
		uniforms: { u_offsetX: 0.024, u_offsetY: 0 },
	});
	graph.blend({ background, foreground, mode: "screen" });
}
const builders = {
	"multiple-fault": multipleFault,
	"silver-rain": silverRain,
	"film-flare": filmFlare,
	"film-mount": filmMount,
	"early-reel": earlyReel,
	"broken-signal": brokenSignal,
} satisfies Record<LumiAlbumKind, (plan: AlbumPlan) => void>;
export function insertClock({
	frameRate,
	speed,
}: {
	frameRate: number;
	speed: number;
}) {
	const start = 1.72;
	const duration = 0.16;
	const rate = frameRate / speed;
	// A repeated single request never asks the second decoder to seek backwards.
	const phaseLocked =
		Number.isInteger(3 * rate) &&
		Math.ceil(start * rate) === Math.floor((start + duration) * rate);
	return ({ seconds, time }: { seconds: number; time: number }) => {
		const requested = Math.round(
			remap({ progress: (time - start) / duration }) * 4
		);
		const firstLoop = (Math.round(seconds * 1e6) / 1e6) * speed < 3;
		return Math.max(0, requested - Number(firstLoop || phaseLocked));
	};
}
export async function openLumiAlbum({
	kind,
	...session
}: LayerSession & { kind: LumiAlbumKind }) {
	const { width, height, data, values } = session;
	const graph = layerGraph({ width, height });
	builders[kind]({
		width,
		height,
		graph,
		animation: data.animation,
		values,
		stages: materialStages(session),
	});
	if (kind === "broken-signal")
		graph.passes[graph.passes.length - 1].sourceAlpha = true;
	compositeLastLayer({ graph, topDown: kind === "film-mount" });
	if (kind === "multiple-fault") {
		const clip = session.profile.clips?.[0];
		if (!clip || clip.frames !== 75 || clip.fps !== 25)
			throw new Error("Missing glitch movie.");
		const timing = { speed: values[0], duration: 3, primeOnce: true };
		const flashFrame = insertClock({
			frameRate: session.frameRate,
			speed: layerSpeed(timing),
		});
		const main = layerVideoClock({
			clip,
			timing,
			frameRate: session.frameRate,
		});
		return openLayerSession({
			...session,
			graph,
			timing,
			clips: [clip, clip],
			video: (f) => [main(f).index, flashFrame(f)],
		});
	}
	const timing =
		kind === "early-reel"
			? { duration: 3 }
			: {
					duration: 3 - 0.00001,
					speed: values[0],
					wrapAtEnd: kind === "broken-signal",
				};
	return openLayerSession({
		...session,
		premultiply: kind === "film-mount" ? "*" : undefined,
		graph,
		timing,
	});
}
