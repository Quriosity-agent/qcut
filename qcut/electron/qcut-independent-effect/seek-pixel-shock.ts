import { readCurveSet } from "./animation-curves.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import {
	layerElapsed,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment, materialStages } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

const tracks = [
	"Position_7",
	"Horizontal_Intensity_9",
	"Vertical_Intensity_9",
	"Opacity_8",
	"Threshold_5",
	"Turn_5",
	"Opacity_5",
	"Threshold_4",
	"Turn_4",
	"Opacity_4",
];

export function shockTime({
	seconds,
	duration,
	speed,
}: Pick<FrameTime, "seconds" | "duration"> & { speed: number }) {
	const stamp = layerElapsed({ seconds, speed: 1 });
	const rate = 0.5 + 1.5 * speed;
	return {
		seconds: (stamp * rate) % (2 / rate),
		fade: Math.min(1, Math.max(0, (Math.max(3, duration) - stamp) / 0.3)),
	};
}

// Rank fields encode integer indices. Only the rank texture uses point sampling.
export function pixelSortSource({ bytes }: { bytes: Buffer }) {
	const source = fragment({ bytes });
	const ranked = source.replace(
		/texture2D\(infoTexture, (\w+)\)/g,
		"texelFetch(infoTexture,ivec2($1*textureSize(infoTexture,0)),0)"
	);
	if (ranked === source || /texture2D\s*\(\s*infoTexture/.test(ranked))
		throw new Error("Unexpected pixel sorting material.");
	return ranked;
}

// Preserve the float matrix multiplies. A sub-texel change can switch a rank
// and move a high-contrast edge across an entire run of sorted pixels.
function motionAxis({ span, offset }: { span: number; offset: number }) {
	const scale = Math.fround(1 / span);
	const center = Math.fround(scale * Math.fround(span / 2));
	const displaced = Math.fround(scale * Math.fround(span / 2 - offset));
	return center - displaced;
}

const motionVertex = `#version 410 core
out vec2 vUv;
uniform vec4 qClock;
void main(){
 vec2 corner=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 gl_Position=vec4(2.*corner-1.,0.,1.);
 gl_Position.y=-gl_Position.y;
 vUv=corner+qClock.xy;
}`;

// Keep the source in top-down order until after mirror wrapping. Mirroring
// the coordinate alone changes how bilinear weights round at half steps.
const topDownInput = `#version 410 core
out vec4 pixel;
uniform sampler2D raw;
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 pixel=texelFetch(raw,ivec2(p.x,textureSize(raw,0).y-1-p.y),0);
}`;

function mirrorSource({ bytes, replace }: Parameters<typeof fragment>[0]) {
	return fragment({ bytes, replace }).replace(
		/texture2D\(tex, (uv|fract\(uv\))\)/g,
		"texture2D(tex,vec2(($1).x,1.-($1).y))"
	);
}

type Settings = Pick<LayerSession, "width" | "height" | "values" | "data">;
function shockAnimation({ width, height, values, data }: Settings) {
	const [range = 0.5, intensity = 0.5, speed = 1 / 3] = values;
	if (!data.animation) throw new Error("Missing pixel shock motion.");
	const curves = readCurveSet({
		text: data.animation.toString("utf8"),
		name: "AE",
		tracks,
	});
	const screenScale = 1080 / Math.min(width, height);
	let previous: FrameTime | undefined;
	let state: number[] = [];
	return (frame: FrameTime) => {
		if (previous === frame) return state;
		const { seconds, fade } = shockTime({ ...frame, speed });
		const [[x, y], [u], [v], [a], ...sorts] = curves.map((c) => c({ seconds }));
		const distance = range * 2 * fade;
		state = [
			motionAxis({ span: width * screenScale, offset: (540 - x) * distance }),
			motionAxis({ span: height * screenScale, offset: (y - 960) * distance }),
			u * 0.01 * fade,
			v * 0.01 * fade,
			a * 0.01 * fade,
			...[0, 3].flatMap((i) => [
				1 + (sorts[i][0] / 100 - 1) * intensity,
				90 - sorts[i + 1][0],
				sorts[i + 2][0] * 0.01 * fade,
			]),
		];
		previous = frame;
		return state;
	};
}

export function pixelShockGraph(settings: Settings) {
	const { width, height } = settings;
	const material = materialStages(settings);
	if (material.length !== 11 || settings.data.textures.length !== 1)
		throw new Error("Invalid pixel shock material.");
	const [
		motion,
		displace,
		grade,
		blend,
		rotation,
		mask,
		trim,
		rank,
		sort,
		scale,
		over,
	] = material;
	const sample = shockAnimation(settings);
	const clock = (frame: FrameTime) => sample(frame).slice(0, 5);
	const graph = layerGraph({ width, height });
	const source = graph.stage({
		source: topDownInput,
		inputs: { raw: 0 },
		uniforms: {},
	});
	const moved = graph.stage({
		vertex: motionVertex,
		source: mirrorSource({ bytes: motion }),
		inputs: { u_inputTex: source },
		uniforms: {},
		clock,
	});
	const warped = graph.stage({
		source: mirrorSource({
			bytes: displace,
			replace: {
				u_horizontalIntensity: "qClock.z",
				u_verticalIntensity: "qClock.w",
			},
		}),
		inputs: { u_horizontalImage: 0, u_verticalImage: 0, u_InputTexture: moved },
		uniforms: {
			u_horizontalFlag: 1,
			u_verticalFlag: 1,
			u_horizontalType: 0,
			u_verticalType: 1,
			u_ScreenParams: screenParams(settings),
			u_edgeType: 1,
		},
		clock,
	});
	const lut = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { inputImageTexture: warped, inputImageTexture2: -1 },
		uniforms: { uniAlpha: 1, flipY: 0 },
	});
	let layer = graph.stage({
		source: fragment({ bytes: blend, replace: { u_opacity0: "qExtra.x" } }),
		inputs: { u_base: warped, u_src0: lut },
		uniforms: {},
		clock,
	});
	const half = { width: 256, height: Math.max(1, Math.floor(height * 0.5)) };
	const rotate = { rotate: "qClock.y" };
	const sortedSource = pixelSortSource({ bytes: sort });
	for (const offset of [5, 8]) {
		const pose = (frame: FrameTime) => sample(frame).slice(offset, offset + 3);
		const raw = graph.stage({
			source: fragment({ bytes: rotation, replace: rotate }),
			inputs: { inputImageTexture: layer },
			uniforms: {},
			clock: pose,
			...half,
		});
		const select = graph.stage({
			source: fragment({ bytes: mask, replace: { threshold: "qClock.x" } }),
			inputs: { inputImageTexture: raw },
			uniforms: {
				randomSeed: 0.81,
				sortType: 0,
				triggerType: 0,
				blockSize: 0.5,
				u_ScreenParams: screenParams(half),
				affectType: 0,
				randomly: 0,
			},
			clock: pose,
			...half,
		});
		const refined = graph.stage({
			source: fragment({ bytes: trim }),
			inputs: { maskTexture: select },
			uniforms: { offset: 0, offsetRandom: 0, maxLength: 1, randomSeed: 0.81 },
			...half,
		});
		const info = graph.stage({
			source: fragment({ bytes: rank }),
			inputs: { maskTexture: refined },
			uniforms: {},
			...half,
		});
		const maps = { infoTexture: info, maskTexture: refined };
		const order = { reverseSort: 0, cycle: -1 };
		const sorted = graph.stage({
			source: sortedSource,
			inputs: { ...maps, inputImageTexture: raw },
			uniforms: order,
			width: 256,
			height: 1280,
		});
		const out = graph.stage({
			source: fragment({ bytes: scale, replace: rotate }),
			inputs: { ...maps, inputImageTexture: layer, scaleTexture: sorted },
			uniforms: {
				...order,
				outputType: 0,
				blurSize: 0,
				featherStart: 0,
				featherEnd: 0,
			},
			clock: pose,
		});
		layer = graph.stage({
			source: fragment({ bytes: over, replace: { u_opacity0: "qClock.z" } }),
			inputs: { u_base: layer, u_src0: out },
			uniforms: {},
			clock: pose,
		});
	}
	compositeLastLayer({ graph });
	return graph;
}

export function openPixelShock(session: LayerSession) {
	return openLayerSession({ ...session, graph: pixelShockGraph(session) });
}
