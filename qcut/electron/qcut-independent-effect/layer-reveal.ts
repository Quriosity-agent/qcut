import { sourceOverStage } from "./source-composite.js";
import { layerAnimation } from "./layer-animation.js";
import { directionPass, gaussianPass } from "./layer-blur.js";
import { layerGraph } from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import { LAYER_REVEAL_PRESETS } from "./layer-reveal-presets.js";
import {
	imageIndex,
	layerVideoClock,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { materialStages } from "./seek-graph.js";

export type RevealKind = (typeof LAYER_REVEAL_PRESETS)[number]["kind"];
export function isRevealLayer(kind: string): kind is RevealKind {
	return LAYER_REVEAL_PRESETS.some((p) => p.kind === kind);
}

export function openRevealLayer({
	kind,
	...session
}: LayerSession & { kind: RevealKind }) {
	const {
		data,
		width,
		height,
		values: [speed, blur = 0.5, size = 0.5],
	} = session;
	const graph = layerGraph({ width, height });
	const channel = layerAnimation(data);
	const [x, y] = materialStages(session);
	const plan = { graph, width, height, layer: 0 };
	if (kind === "steam-wipe") {
		const clip = session.profile.clips?.[0];
		if (!clip) throw new Error("Missing frost layer.");
		const clock = layerVideoClock({
			clip: { ...clip, keyDuration: 91 / 30 },
			timing: { speed },
			frameRate: session.frameRate,
		});
		const zoom = channel({ name: "LumiLayer_90505-trs#scale#vector" });
		const defocus = channel({
			name: "LumiLayer_90504-trs-matte-blend#scale#vector",
		});
		const background = graph.place({
			layer: 0,
			pose: (frame) => ({ scale: zoom(frame) * 0.01 }),
		});
		const blurred = gaussianPass({
			...plan,
			x,
			y,
			quality: 0.5,
			strength: 50,
			maximum: 50,
		});
		const plate = graph.place({ layer: -1 });
		const frost = graph.place({ layer: plate, pose: { scale: 1.15 } });
		const mask = { layer: frost, mode: "luma" } as const;
		const mist = graph.place({
			layer: blurred,
			pose: (frame) => ({ scale: defocus(frame) * 0.01 }),
			over: { background, mask },
		});
		graph.place({
			layer: plate,
			pose: { scale: 1.15 },
			over: { background: mist, mode: "soft-light", mask },
		});
		graph.stage(sourceOverStage({ layer: graph.passes.length }));
		return openLayerSession({
			...session,
			graph,
			timing: { speed },
			video: ({ seconds }) => [clock({ seconds }).index],
		});
	}
	const { place } = layerLayout({
		animation: data.animation,
		graph,
		width,
		height,
	});
	const move = "LumiLayer_202-trs-blend#position#vector";
	const left = channel({ name: move });
	const top = channel({ name: move, axis: 1 });
	const scale = channel({ name: "LumiLayer_202-trs-blend#scale#vector" });
	const opacity = channel({ name: "LumiLayer_202-trs-blend#opacity#number" });
	const amount = channel({ name: "LumiLayer_168-trs-blend#opacity#number" });
	const streak = directionPass({
		...plan,
		bytes: x,
		amount: 320 * blur,
		quality: 0.25,
		angle: 90,
	});
	const background = graph.blend({
		background: 0,
		foreground: streak,
		opacity: (frame) => amount(frame) * 0.01,
	});
	const layer = place({ id: 202, layer: -1, scale: 0.5 + size });
	graph.place({
		layer,
		over: { background },
		pose: (frame) => ({
			opacity: opacity(frame) * 0.01,
			x: left(frame) / 1280,
			y: 1 - top(frame) / 1280,
			scale: 1 + (scale(frame) * 0.01 - 1) * (0.5 + size),
		}),
	});
	return openLayerSession({
		...session,
		graph,
		timing: {
			duration: 2,
			initialSpeed: speed === undefined ? 0.5 : 0.1 + 0.9 * speed,
		},
		images: ({ time }) => [imageIndex({ time, span: 5, fps: 24, frames: 36 })],
	});
}
