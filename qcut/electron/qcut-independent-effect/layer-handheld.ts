import { projectionLayers } from "./layer-projection.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { sourceOverStage, topDownQuad } from "./source-composite.js";
import { filmGrain, grainTime } from "./layer-grain.js";
import { radialPass } from "./layer-radial.js";
import { materialStages } from "./seek-graph.js";
import { LAYER_HANDHELD_PRESETS } from "./layer-handheld-presets.js";

export type HandheldKind = (typeof LAYER_HANDHELD_PRESETS)[number]["kind"];
export function isHandheld(kind: string): kind is HandheldKind {
	return LAYER_HANDHELD_PRESETS.some((p) => p.kind === kind);
}

export function jitterMotion({
	seconds,
	frequency,
	amplitude,
	width,
	height,
	shutter = false,
}: {
	seconds: number;
	frequency: number;
	amplitude: number;
	width: number;
	height: number;
	shutter?: boolean;
}) {
	const a = seconds * frequency * Math.PI;
	const x =
		0.25 * Math.cos(a) + 0.16 * Math.sin(a * 1.5) + 0.09 * Math.cos(a * 2.5);
	const y =
		0.25 * Math.sin(a) + 0.16 * Math.cos(a * 1.5) + 0.09 * Math.sin(a * 2.5);
	// The non-shutter path multiplies the translated anchor by a single-precision reciprocal.
	const shift = ({ distance, side }: { distance: number; side: number }) => {
		const f = Math.fround,
			half = side * 0.5,
			anchor = f(half - amplitude * distance);
		return shutter ? f(half) - anchor : 0.5 - f(anchor * f(1 / side));
	};
	return [
		shift({ distance: x, side: width }),
		shift({ distance: y, side: height }),
	];
}
const jitterShader = layerShader({
	body: `
uniform sampler2D image;
vec4 pointAt(vec2 delta){
 vec2 uv=vUv+delta;
 return texture(image,abs(mod(uv+1.,2.)-1.));
}
void main(){
 vec4 r=pointAt(qClock.xy),gb=pointAt(qClock.zw);
 pixel=vec4(r.r,gb.gb,max(r.a,gb.a));
}`,
});
// A ten-pixel sampling step exceeds both shutter intervals for this revision.
const shutterShader = layerShader({
	body: `
uniform sampler2D image;
uniform vec2 span;
vec4 pointAt(vec2 delta){
 vec2 uv=(vUv*span+vec2(delta.x,-delta.y))/span;
 return texture(image,abs(mod(uv+1.,2.)-1.));
}
void main(){
 vec4 r=(pointAt(qClock.xy)+pointAt(qExtra.xy))*.5;
 vec4 gb=(pointAt(qClock.zw)+pointAt(qExtra.zw))*.5;
 pixel=vec4(r.r,gb.gb,max(r.a,gb.a));
}`,
});
export function handheldGraph({
	width,
	height,
	stages,
}: {
	width: number;
	height: number;
	stages: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const scale = 1080 / Math.min(width, height);
	const size = { width: width * scale, height: height * scale };
	function shake({
		image,
		frequency,
		amplitude,
		red = 1,
		shutter = false,
	}: {
		image: number;
		frequency: number;
		amplitude: number;
		red?: number;
		shutter?: boolean;
	}) {
		function point({ seconds }: { seconds: number }) {
			const base = { ...size, seconds, frequency, amplitude, shutter };
			const green = jitterMotion(base);
			return [
				...(red === 1
					? green
					: jitterMotion({ ...base, amplitude: amplitude * red })),
				...green,
			];
		}
		return graph.stage({
			inputs: { image },
			...(image === 0 ? {} : { vertex: topDownQuad }),
			uniforms: shutter ? { span: [size.width, size.height] } : {},
			source: shutter ? shutterShader : jitterShader,
			clock: (frame: FrameTime) => {
				// The handheld motion and grain use presentation time, independent of the AE speed slider.
				const seconds = grainTime(frame);
				return shutter
					? [...point({ seconds: seconds - 1 / 60 }), ...point({ seconds })]
					: point({ seconds });
			},
		});
	}
	function blur({ layer, amount = 3 }: { layer: number; amount?: number }) {
		return radialPass({
			graph,
			layer,
			width,
			height,
			amount: () => amount,
			quality: 0.2,
			bytes: stages[1],
			border: 1,
		});
	}
	const image = shake({ image: 0, frequency: 9, amplitude: 3.84 });
	const film = blur({
		layer: shake({ image: -1, frequency: 12, amplitude: 2.88, red: 2 }),
	});
	const base = graph.blend({ background: image, foreground: film });
	const mask = blur({
		layer: shake({ image: -2, frequency: 12, amplitude: 3.84 }),
	});
	const project = projectionLayers({ graph, width, height, bytes: stages[2] });
	const center = project({
		layer: image,
		base,
		mask,
		pose: { scaleX: -1, scaleY: 1 },
	});
	const top = blur({
		layer: shake({
			image: -3,
			frequency: 12,
			amplitude: 2.88,
			red: 3,
			shutter: true,
		}),
		amount: -6,
	});
	const framed = graph.blend({ background: center, foreground: top });
	const layer = filmGrain({
		graph,
		layer: framed,
		width,
		height,
		bytes: stages[0],
		scale: 0.2,
		contrast: 0.5,
		intensity: 0.05,
		combine: 4,
		seed: ({ seconds }) => (Math.round(seconds * 1e6) % 100000) / 1000,
	});
	graph.stage(sourceOverStage({ layer }));
	return graph;
}
export function openHandheld(session: LayerSession & { kind: HandheldKind }) {
	const graph = handheldGraph({ ...session, stages: materialStages(session) });
	return openLayerSession({ ...session, graph, premultiply: "*" });
}
