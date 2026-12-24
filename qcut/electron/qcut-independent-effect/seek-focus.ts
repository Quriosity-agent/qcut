import { layerGraph, layerShader } from "./layer-composition.js";
import {
	layerSpeed,
	type LayerSession,
	openLayerSession,
} from "./layer-session.js";
import { ease } from "./seek-keyframes.js";
import { SEEK_FOCUS_PRESETS } from "./seek-focus-presets.js";
export type FocusKind = (typeof SEEK_FOCUS_PRESETS)[number]["kind"];
export function isFocus(kind: string): kind is FocusKind {
	return SEEK_FOCUS_PRESETS.some((p) => p.kind === kind);
}
export function ideaTiming({
	seconds,
	values,
}: {
	seconds: number;
	values: LayerSession["values"];
}) {
	const [speed, dark = 1, , size = 0.4] = values;
	const progress =
		(Math.round(seconds * 1e6) / 1e6) * 3.75 * layerSpeed({ speed });
	const fade = Math.min(1, Math.max(0, progress - 2.5));
	// The lens samples the inverse time parameter itself, including the endpoint half-step.
	const phase = ease({
		segment: { x1: 0.07, x2: 0.47, y1: 1 / 3, y2: 2 / 3 },
		progress: progress > 1 ? fade : progress,
	});
	return [fade * dark + 1 - dark, size * 0.1, progress > 1 ? 1 - phase : phase];
}
export async function openFocus(session: LayerSession & { kind: FocusKind }) {
	const { width, height, values } = session;
	const graph = layerGraph({ width, height });
	const clock = ({ seconds }: { seconds: number }) =>
		ideaTiming({ seconds, values });
	// The no-vision camera supplies a zero matte. The tracked sticker is absent even at full opacity.
	const shade = graph.stage({
		source: layerShader({
			body: `
uniform sampler2D image;
void main(){pixel=vec4(texture(image,vUv).rgb*qClock.x,1.);}
`,
		}),
		inputs: { image: 0 },
		uniforms: {},
		clock,
	});
	graph.stage({
		vertex: `#version 410 core
out vec2 vUv;
uniform vec4 qClock;
void main(){
vec2 uv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
gl_Position=vec4(uv*2.-1.,0.,1.);
vUv=mix(vec2(qClock.y*qClock.z),vec2(mix(1.,1.-qClock.y,qClock.z)),uv);
}`,
		source: layerShader({
			body: `
uniform sampler2D image;
void main(){pixel=texture(image,vUv);}
`,
		}),
		inputs: { image: shade },
		uniforms: {},
		clock,
	});
	return openLayerSession({ ...session, graph });
}
