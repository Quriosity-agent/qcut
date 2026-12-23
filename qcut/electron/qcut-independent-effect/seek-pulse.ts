import { sourceOverStage } from "./source-composite.js";
import { fragment, materialStages } from "./seek-graph.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { SEEK_PULSE_PRESETS } from "./seek-pulse-presets.js";

export type PulseKind = (typeof SEEK_PULSE_PRESETS)[number]["kind"];
export function isPulse(kind: string): kind is PulseKind {
	return SEEK_PULSE_PRESETS.some((p) => p.kind === kind);
}
const directions = [
	[-1, -1],
	[1, 1],
	[1, -1],
	[-1, 1],
	[0, 0],
];

function secondsAt({ seconds }: { seconds: number }) {
	return Math.round(seconds * 1e6) / 1e6;
}
export function impactFrame({
	seconds,
	speed,
	intensity = 0.5,
}: {
	seconds: number;
	speed?: number;
	intensity?: number;
}) {
	const t =
		secondsAt({ seconds }) * (speed === undefined ? 1 : 0.5 + 1.5 * speed);
	const index = Math.floor(t * 15);
	const remaining = t > 1 ? 0 : 14 - (index % 15);
	const [x, y] = directions[index % 5];
	const distance = (remaining * (0.008 + 0.016 * intensity)) / 6;
	return {
		index: Math.min(32, Math.floor(Math.fround(Math.fround(t) * 30))),
		x: x * distance,
		y: y * distance,
		scale: remaining ? 0.92 : 1,
	};
}

export function stopFrame({ seconds }: { seconds: number }) {
	const t = secondsAt({ seconds });
	const phase = 1 - (Math.min(t, 2) - 1) ** 2;
	return {
		index: Math.min(32, Math.floor(Math.fround(t) * 16)),
		time: phase * 0.5,
		range: phase < 0.01 ? 0 : 0.05,
		scale: 1 / Math.max(1, 0.8 + phase),
		lookup: t > 2.8 ? 0 : t > 2 ? 2 : 1,
	};
}
function stopGraph({
	graph,
	session,
}: {
	graph: LayerGraph;
	session: LayerSession;
}) {
	const { width, height, data } = session;
	const [lut, blend, ripple] = materialStages({ data });
	const lookup = fragment({ bytes: lut })
		.replace("void main", "uniform sampler2D opening,closing;\nvoid main")
		.replace(
			"lm_take_effect_filter(inputImageTexture2,curColor,1.0)",
			`(qClock.x<.5?
 lm_take_effect_filter(opening,curColor,1.):
 qClock.x<1.5?lm_take_effect_filter(inputImageTexture2,curColor,1.):
 lm_take_effect_filter(closing,curColor,1.))`
		);
	const graded = graph.stage({
		source: lookup,
		inputs: {
			inputImageTexture: 0,
			opening: -1,
			inputImageTexture2: -2,
			closing: -3,
		},
		uniforms: {},
		clock: (frame) => [stopFrame(frame).lookup],
	});
	// The overlay targets a fixed portrait surface even for landscape sources.
	const pulse = graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { inputImageTexture: graded, _MainTex: -4 },
		uniforms: {
			baseTexWidth: width,
			baseTexHeight: height,
			fullBlendTexSize: [500, 500],
			blendMode: 21,
			size: 1,
			alphaFactor: 1,
		},
		width: 720,
		height: 1280,
	});
	graph.stage({
		source: fragment({
			bytes: ripple,
			replace: { time: "qClock.x", range: "qClock.y" },
		}),
		vertex: `#version 410 core
uniform vec4 qClock;
out vec2 vUv;
void main(){
 vUv=vec2(1-(gl_VertexID&1), gl_VertexID>>1);
 gl_Position=vec4((vUv*2.-1.)*qClock.z,0.,1.);
}`,
		inputs: { _MainTex: pulse, inputImageTexture2: 0 },
		uniforms: { inputWidth: width, inputHeight: height },
		clock: (frame) => {
			const { time, range, scale } = stopFrame(frame);
			return [time, range, 1 / scale];
		},
	});
}

function noMatteRim({
	graph,
	neon,
	values,
}: {
	graph: LayerGraph;
	neon: boolean;
	values: LayerSession["values"];
}) {
	const [speed = 0.33, luminance = 1] = values;
	// With no subject mask the rim shader uses its minimum light level.
	graph.stage({
		inputs: neon ? { original: 0, cycle: -1 } : { original: 0 },
		uniforms: {},
		clock: (frame) => [secondsAt(frame) * (0.5 + 1.5 * speed), luminance],
		source: layerShader({
			body: `
 uniform sampler2D original,cycle;
 void main(){
  vec4 base=texture(original,vUv);
  vec3 light=vec3(.05);
  ${
		neon
			? `
  vec2 edge=abs(vUv-.5);
  vec2 amount=max(vec2(0.),vec2(1.)-(.5-edge)/vec2(.075,.0421875));
  float pulse=max(amount.x,amount.y)*fract(qClock.x*80.);
  float u=abs(mod(qClock.x*.33-1.,2.)-1.);
  light*=(1.+smoothstep(0.,1.,pulse)*5.*qClock.y)*texture(cycle,vec2(u,0.)).rgb;
  `
			: ""
	}
  pixel=vec4(.8*base.rgb+light,base.a);
 }`,
		}),
	});
}

export function openPulse({
	kind,
	...session
}: LayerSession & { kind: PulseKind }) {
	const { width, height, data, values } = session;
	const graph = layerGraph({ width, height });
	const [speed, intensity, filter] = values;
	switch (kind) {
		case "impact-flash": {
			const [screen, shake] = materialStages({ data });
			const frameAt = ({ seconds }: { seconds: number }) =>
				impactFrame({ seconds, speed, intensity });
			let background = 0;
			for (const layer of [-1, -2]) {
				background = graph.stage({
					source: fragment({ bytes: screen }),
					inputs: { inputImageTexture: background, _MainTex: layer },
					uniforms: {},
				});
			}
			graph.stage({
				source: fragment({
					bytes: shake,
					replace: { direction: "qClock.xy", scale: "vec2(qClock.z)" },
				}),
				inputs: { inputImageTexture: background },
				uniforms: {},
				clock: (frame) => {
					const { x, y, scale } = frameAt(frame);
					return [x, y, scale];
				},
			});
			graph.stage(sourceOverStage({ layer: graph.passes.length }));
			return openLayerSession({
				...session,
				graph,
				images: (frame) => {
					const { index } = frameAt(frame);
					return [index, index];
				},
			});
		}
		case "time-stop":
			stopGraph({ graph, session });
			return openLayerSession({
				...session,
				graph,
				images: (frame) => [stopFrame(frame).index],
			});
		case "neon-rim":
		case "white-rim":
			noMatteRim({ graph, neon: kind === "neon-rim", values });
			break;
		case "color-echo":
			// The subject trail has zero coverage in the no-CV renderer.
			graph.stage({
				source: fragment({ bytes: data.fragment }),
				inputs: {
					inputImageTexture: 0,
					oriImageTexture: 0,
					maskTexture: 0,
					myfilter: -1,
				},
				uniforms: {
					how: filter ?? 0.8,
					alpha: 0,
					imageWidth: width,
					imageHeight: height,
				},
			});
			break;
		case "natural-glitter":
			graph.stage({
				source: fragment({ bytes: data.fragment }),
				inputs: { inputImageTexture: 0, inputImageTexture2: -1 },
				uniforms: { uniAlpha: 1 },
			});
			break;
	}
	return openLayerSession({ ...session, graph });
}
