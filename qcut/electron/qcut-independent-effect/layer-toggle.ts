import { orbitLayer, orbitTransform } from "./layer-orbit.js";
import { layerAnimation } from "./layer-animation.js";
import { directionPass } from "./layer-blur.js";
import {
	layerShader,
	layerGraph,
	type FrameTime,
} from "./layer-composition.js";
import { kineticGlow } from "./layer-kinetic.js";
import { nearestAspect } from "./layer-layout.js";
import {
	openLayerSession,
	type LayerSession,
	imageIndex,
} from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";

import { LAYER_TOGGLE_PRESETS } from "./layer-toggle-presets.js";
export type ToggleKind = (typeof LAYER_TOGGLE_PRESETS)[number]["kind"];
export function isToggle(kind: string): kind is ToggleKind {
	return LAYER_TOGGLE_PRESETS.some((p) => p.kind === kind);
}
const layouts: Record<string, readonly [number, number, number]> = {
	"1_1": [1, 1, 3],
	"3_4": [1, 1, 0],
	"9_16": [1, 1, 0],
	"5.8": [1, 0.842, 0],
	"16_9": [0.65, 1, 0],
	"2_1": [0.57, 0.891, 3],
	"1.85_1": [0.74, 0.815, 3],
	"2.35_1": [0.54, 0.71, 3],
	"4_3": [1, 1, 0],
};
export function toggleLayout({ aspect }: { aspect: number }) {
	const key = nearestAspect({ aspect, choices: Object.keys(layouts) });
	const [mask, button, edge] = layouts[key];
	return { key, mask, button, edge };
}
export function toggleImages({ time }: { time: number }) {
	return [
		imageIndex({ time, span: 3, fps: 25, frames: 75 }),
		time < 2 ? imageIndex({ time, span: 2, fps: 25, frames: 50 }) : 0,
	];
}
export function toggleGraph({
	width,
	height,
	animation,
	stages,
}: {
	width: number;
	height: number;
	animation?: Buffer | null;
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const track = layerAnimation({ animation });
	const layout = toggleLayout({ aspect: width / height });
	const threshold = track({ name: "LumiGlow_276-effect0#threshold#number" });
	const amount = track({
		name: "LumiDirectionalBlurs_276-effect1#blurIntensity#number",
	});
	const scale = track({ name: "LumiLayer_276-trs-blend#scale#vector" });
	const rotated = graph.during({
		visible: (f) => f.time >= 1.88,
		render: () => {
			const lit = kineticGlow({
				width,
				height,
				graph,
				layer: 0,
				stages: stages.slice(1, 5),
				threshold,
				intensity: () => 1,
				radius: 51,
				sourceAlpha: true,
				quality: 0.2,
			});
			const blurred = directionPass({
				width,
				height,
				graph,
				layer: lit,
				amount,
				angle: 0,
				bytes: stages[5],
			});
			return orbitLayer({
				graph,
				width,
				height,
				bytes: stages[6],
				preserveEdges: true,
				layer: blurred,
				clock: (f) => orbitTransform({ scale: scale(f), angle: 90 }),
			});
		},
	});
	const base = graph.place({
		layer: 0,
		pose: (f) => ({ scale: 1.009, opacity: Number(f.time < 1.92) }),
		over: { background: rotated },
	});
	const moving = layout.mask < 1;
	const still = layout.key === "5.8" ? [0.32666290868095, 0.7] : [0.25, 0.75];
	const name =
		"LumiAnimSeqLoadAndCrop_2374-effect0#position_" + layout.key + "#vector";
	const x = moving ? track({ name }) : undefined;
	const y = moving ? track({ name, axis: 1 }) : undefined;
	function sequence({ mask }: { mask: boolean }) {
		const size = mask ? layout.mask : layout.button;
		return graph.stage({
			source: fragment({
				bytes: stages[0],
				replace: { u_position: "qClock.xy" },
			}),
			inputs: { u_seqTexture: mask ? -1 : -2 },
			uniforms: {
				u_yFlip: 1,
				u_convertAlpha: 0,
				u_scale: [size, size],
				u_rotation: 0,
				u_pivot: mask ? [0, 0] : [-0.25, 0.25],
				u_seqTexSize: mask ? [360, 640] : [540, 960],
				u_cropType: 1,
				u_edgeType: mask ? (moving ? 0 : 3) : layout.edge,
				u_opacity: 1,
				u_ScreenParams: screenParams({ width, height }),
			},
			clock: (f: FrameTime) =>
				mask
					? [0, 0]
					: [(x?.(f) ?? still[0]) - 0.5, (y?.(f) ?? still[1]) - 0.5],
		});
	}
	const masked = graph.blend({
		background: base,
		foreground: sequence({ mask: true }),
	});
	const layer = graph.blend({
		background: masked,
		foreground: sequence({ mask: false }),
		opacity: (f) => Number(f.time < 2),
	});
	graph.stage({
		source: layerShader({
			body: "uniform sampler2D result,switched;void main(){pixel=vec4((qClock.x>0.?texture(switched,vUv):texture(result,vUv)).rgb,1.);}",
		}),
		inputs: { result: layer, switched: base },
		uniforms: {},
		clock: (f) => [Number(f.time === 2)],
	});
	return graph;
}
export function openToggle(session: LayerSession & { kind: ToggleKind }) {
	const graph = toggleGraph({
		...session,
		animation: session.data.animation,
		stages: materialStages(session),
	});
	return openLayerSession({
		...session,
		graph,
		images: toggleImages,
		timing: { speed: session.values[0] },
	});
}
