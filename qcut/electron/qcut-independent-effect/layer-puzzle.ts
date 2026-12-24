import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import { LAYER_PUZZLE_PRESETS } from "./layer-puzzle-presets.js";
import {
	imageIndex,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { shadowPass } from "./layer-shadow.js";
import { materialStages } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
export type PuzzleKind = (typeof LAYER_PUZZLE_PRESETS)[number]["kind"];
export function isPuzzle(kind: string): kind is PuzzleKind {
	return LAYER_PUZZLE_PRESETS.some((p) => p.kind === kind);
}
export function puzzleControls({
	values,
	center,
}: {
	values: LayerSession["values"];
	center: { x: number; y: number };
}) {
	const [speed, size = 0.5, horizontal = 0.5, vertical = 0.5, texture = 0.5] =
		values;
	return {
		speed,
		scale: size * 2,
		opacity: Math.min(1, texture * 2),
		overrides: {
			x: center.x * 2 * horizontal,
			y: 1 + (center.y - 1) * 2 * vertical,
		},
	};
}

export function puzzleFrame({ time }: Pick<FrameTime, "time">) {
	// The slider artwork has a longer time track than the enclosing three-second loop.
	return imageIndex({ time, span: 92 / 30, fps: 30, frames: 91 });
}

export function openPuzzle(session: LayerSession & { kind: PuzzleKind }) {
	const { width, height, data, values } = session;
	const graph = layerGraph({ width, height });
	const layout = layerLayout({
		animation: data.animation,
		width,
		height,
		graph,
	});
	const channel = layerAnimation(data);
	const intensity = channel({
		name: "LumiGaussianBlur_1630-effect0#blurIntensity#number",
	});
	const reveal = channel({ name: "LumiLayer_1751-trs#opacity#number" });
	const movement = channel({
		name: "LumiLayer_1684-trs-blend#position#vector",
	});
	const fade = channel({ name: "LumiLayer_1684-trs-blend#opacity#number" });
	const [x, y, ...materials] = materialStages(session);
	const blurred = gaussianPass({
		graph,
		width,
		height,
		layer: 0,
		strength: intensity,
		maximum: 10,
		x,
		y,
	});
	const { pose } = layout.placement({ id: 1692 });
	const { speed, scale, overrides, opacity } = puzzleControls({
		values,
		center: pose,
	});
	const shape = layout.place({ id: 1692, layer: -1, scale, overrides });
	const mask = ({ input, invert }: { input: number; invert: boolean }) =>
		graph.stage({
			source: layerShader({
				body:
					"uniform sampler2D original,shape;void main(){float a=texture(shape,vUv).a;pixel=texture(original,vUv)*" +
					(invert ? "(1.-a)" : "a") +
					";}",
			}),
			inputs: { original: input, shape },
			uniforms: {},
		});
	const cast = ({ layer, opacity }: { layer: number; opacity: number }) =>
		shadowPass({
			graph,
			width,
			height,
			materials,
			layer,
			mask: -2,
			angle: 133,
			distance: 5,
			radius: 5,
			opacity,
		});
	const cutout = cast({
		layer: mask({ input: layout.place({ id: 1957, layer: -3 }), invert: true }),
		opacity: 0.5,
	});
	const base = graph.place({
		layer: 0,
		pose: (f: FrameTime) => ({ opacity: reveal(f) * 0.01 }),
	});
	const background = graph.blend({
		background: base,
		foreground: blurred,
		mask: { layer: cutout, mode: "alpha" },
	});
	const piece = cast({
		layer: mask({ input: 0, invert: false }),
		opacity: 0.47,
	});
	const scene = graph.place({
		layer: piece,
		pose: (f: FrameTime) => ({
			x: movement(f) / 1024,
			opacity: fade(f) * 0.01,
		}),
		over: { background },
	});
	const bar = layout.place({ id: 2064, layer: -4 });
	const result = graph.blend({ background: scene, foreground: bar, opacity });
	graph.stage(sourceOverStage({ layer: result }));
	return openLayerSession({
		...session,
		graph,
		timing: { speed },
		images: (f) => [puzzleFrame(f)],
		premultiply: { name: "*", rounding: "byte" },
	});
}
