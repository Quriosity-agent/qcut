import { layerAnimation } from "./layer-animation.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import {
	openLayerSession,
	type LayerSession,
	imageIndex,
} from "./layer-session.js";
import { projectionLayers } from "./layer-projection.js";
import { gaussianPass } from "./layer-blur.js";
import { circularBokeh } from "./layer-circular-bokeh.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { deepGlow } from "./layer-footage-glow.js";
import { radialPass } from "./layer-radial.js";
import { warpField } from "./layer-warp-field.js";

import { materialStages } from "./seek-graph.js";
import { LAYER_UNLOCK_PRESETS } from "./layer-unlock-presets.js";
export type UnlockKind = (typeof LAYER_UNLOCK_PRESETS)[number]["kind"];
export function isUnlock(kind: string): kind is UnlockKind {
	return LAYER_UNLOCK_PRESETS.some((p) => p.kind === kind);
}
export function unlockScale({
	aspect,
	size = 0.5,
}: {
	aspect: number;
	size?: number;
}) {
	const diameter = size * 2;
	if (aspect >= 2.34) return diameter * 0.55;
	if (aspect >= 1.9) return diameter * 0.65;
	if (aspect >= 1.7) return diameter * 0.75;
	return diameter;
}
export function unlockAnchor({ percent }: { percent: number }) {
	const scaleX = percent / 100;
	return {
		x: (0.5 - 0.2183 * scaleX) / 640,
		y: -(0.5 + 1.3876 * scaleX) / 640,
		scaleX,
	};
}
export function openUnlock(session: LayerSession & { kind: UnlockKind }) {
	const { width, height } = session;
	const graph = layerGraph(session);
	const plan = { graph, width, height };
	const [speed, size, radial = 0.1, light = 0.4, blur = 1 / 3] = session.values;
	const track = layerAnimation({ animation: session.data.animation });
	const stages = materialStages(session);
	const soft = track({
		name: "LumiGaussianBlur_87207-effect0#intensity#number",
	});
	const bgScale = track({ name: "LumiLayer_87207-trs#p0_scale#vector" }),
		bgAlpha = track({ name: "LumiLayer_87207-trs#opacity#number" });
	const fgScale = track({ name: "LumiLayer_87205-trs-blend#scale#vector" }),
		fgAlpha = track({ name: "LumiLayer_87205-trs-blend#opacity#number" });
	const sample = track({ name: "LumiBokehBlur_87204-effect0#sample#number" });
	const amount = track({ name: "LumiRadialBlur_87201-effect0#amount#number" });
	const exposure = track({
		name: "LumiDeepGlow_87201-effect1#exposure#number",
	});
	const radius = track({ name: "LumiDeepGlow_87201-effect1#radius#number" });
	const gain = track({ name: "LumiExposure_87201-effect2#exposure#number" });
	const strength = track({
		name: "TurbulenceDisplacement_87201-effect3#size#number",
	});
	const scale = track({
		name: "TurbulenceDisplacement_87201-effect3#quantity#number",
	});
	const visible = (f: FrameTime) => f.time < 1.93333;
	const result = graph.during({
		visible,
		render: () => {
			const screen = gaussianPass({
				...plan,
				layer: 0,
				strength: (f) => soft(f) * blur * 3,
				maximum: 120,
				x: stages[0],
				y: stages[1],
			});
			const dark = flightExposure({
				graph,
				layer: screen,
				bytes: stages[2],
				exposure: () => -1.5,
			});
			const project = projectionLayers({ ...plan, bytes: stages[3] });
			const back = project({
				layer: dark,
				mirror: true,
				pose: (f) => {
					return {
						...unlockAnchor({ percent: bgScale(f) }),
						opacity: bgAlpha(f) / 100,
					};
				},
			});
			const front = project({
				layer: 0,
				base: back,
				pose: (f) => ({ scaleX: fgScale(f) / 100, opacity: fgAlpha(f) / 100 }),
			});
			const focus = circularBokeh({
				...plan,
				layer: front,
				materials: stages.slice(4, 8),
				strength: (f) => (f.time >= 1.5 ? sample(f) : 0),
			});
			const layer = graph.place({
				layer: -1,
				fit: "fill",
				pose: { scale: unlockScale({ aspect: width / height, size }) },
				over: { background: focus, quantize: true },
			});
			const pushed = radialPass({
				...plan,
				layer,
				mode: 1,
				weight: 0.965,
				quality: 0.2,
				amount: (f) => amount(f) * radial * 10,
				bytes: stages[8],
			});
			const halo = deepGlow({
				...plan,
				layer: pushed,
				radius,
				exposure: (f) => exposure(f) * light * 2.5,
				stages: stages.slice(9, 14),
			});
			const lit = flightExposure({
				graph,
				layer: halo,
				bytes: stages[2],
				exposure: gain,
			});
			return warpField({
				...plan,
				layer: lit,
				stages: stages.slice(14),
				scale,
				strength,
			});
		},
	});
	// The hidden panel still composites the source over itself on translucent inputs.
	graph.stage({
		source: layerShader({
			body: "uniform sampler2D base,layer;void main(){vec4 a=texture(base,vUv);vec4 b=qClock.x>0.?texture(layer,vUv):a;pixel=b+a*(1.-b.a);}",
		}),
		inputs: { base: 0, layer: result },
		uniforms: {},
		clock: (f) => [Number(visible(f))],
	});

	return openLayerSession({
		...session,
		graph,
		timing: { speed, duration: Number.MAX_VALUE },
		images: (f: FrameTime) => [
			imageIndex({ time: f.time, span: 2, frames: 120, fps: 60 }),
		],
	});
}
