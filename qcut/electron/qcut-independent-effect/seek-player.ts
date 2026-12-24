import { screenParams } from "./seek-edge-pass.js";
import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import { openLayerSession, type LayerSession } from "./layer-session.js";
import { fragment, materialStages } from "./seek-graph.js";
import { topDownSampler } from "./layer-sampling.js";
import { sourceOverStage, topDownQuad } from "./source-composite.js";

// Position presets use the midpoint between adjacent aspect ratios.
const layouts = [
	{ ratio: 9 / 19, x: 0.502, y: 0.67, radius: 0.69, title: 0.37 },
	{ ratio: 9 / 16, x: 0.503, y: 0.63, radius: 0.69, title: 0.37 },
	{ ratio: 3 / 4, x: 0.502, y: 0.6, radius: 0.69, title: 0.27 },
	{ ratio: 1, x: 0.502, y: 0.52, radius: 0.69, title: 0.14 },
	{ ratio: 4 / 3, x: 0.502, y: 0.52, radius: 0.69, title: 0.14 },
	{ ratio: 16 / 9, x: 0.503, y: 0.52, radius: 0.68, title: 0.15 },
	{ ratio: 19 / 9, x: 0.502, y: 0.5, radius: 0.68, title: 0.15 },
];
export function playerLayout({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1
	)
		throw new RangeError("Invalid player dimensions.");
	const ratio = width / height;
	const layout = layouts.find(
		({ ratio: current }, i) =>
			ratio < (current + (layouts[i + 1]?.ratio ?? Infinity)) / 2
	);
	if (!layout) throw new RangeError("Invalid player aspect ratio.");
	const portrait = layout.ratio < 1;
	const scale = portrait ? 1 : 0.8;
	return {
		...layout,
		icons: {
			u_circlePos: [0.5, layout.ratio === 1 ? 0.9 : 0.87, scale],
			u_highPos: [0.5, layout.title, scale],
			u_hzPos: [0.5, layout.title - 0.03, scale],
			u_playPos: [0.5, layout.title - (portrait ? 0.12 : 0.09), scale],
		},
	};
}

export function playerControls({ values }: Pick<LayerSession, "values">) {
	if (
		values.some(
			(v) => v !== undefined && (!Number.isFinite(v) || v < 0 || v > 1)
		)
	)
		throw new RangeError("Invalid player controls.");
	const [blur = 1, range = 1 / 3, size = 1, filter = 0, x = 0.5, y = 0.5] =
		values;
	const level = filter * 0.5 - 0.2;
	return {
		blur: blur * 30,
		range: range * 3,
		size: 0.5 + size * 0.5,
		brightness: level > 0 ? level * 0.3 : level,
		shift: { u_horizontalShift: x * 2 - 1, u_verticalShift: y * 2 - 1 },
	};
}

function playerMotion({
	animation,
	layout,
	range,
}: {
	animation: Buffer | null | undefined;
	layout: ReturnType<typeof playerLayout>;
	range: number;
}) {
	const channel = layerAnimation({ animation, trackTable: "ae_attribute" });
	const offset = ({ name }: { name: string }) => {
		const x = channel({ name }),
			y = channel({ name, axis: 1 });
		return ({ time }: FrameTime) => {
			const frame = { time: time * 30 };
			return [
				(20 + (x(frame) - 560) * range) / 1080,
				(70 - (y(frame) - 890) * range) / 1920,
			];
		};
	};
	const cover = offset({ name: "ADBE_Position_0_0" });
	const trace = offset({ name: "ADBE_Position_1_1" });
	return (frame: FrameTime) => {
		// Both vectors pass through float storage before the script combines them.
		const [x, y] = trace(frame);
		return [
			...cover(frame),
			Math.fround(layout.x) + Math.fround(x) * 0.72,
			Math.fround(layout.y) + Math.fround(y) * 0.72,
			layout.radius,
		];
	};
}

// The video-only host supplies no audio bins. Its resting line has two dot pitches.
const restingTrace = layerShader({
	body: `
void main(){
 float h=abs(vUv.y-.5);
 float stroke=1.-smoothstep(.001,.002,h);
 float d=abs(fract(vUv.x*185.)-.5);
 float col=stroke*(1.-smoothstep(.125,.25,d));
 vec2 p=vec2((fract(vUv.x*200.)-.5)/200.,h);
 pixel=vec4(.75*(length(p)<=.002?1.:col));
}`,
});

export function playerGraph({
	width,
	height,
	data,
	values,
}: Pick<LayerSession, "width" | "height" | "data" | "values">) {
	const layout = playerLayout({ width, height });
	const { blur, range, size, brightness, shift } = playerControls({ values });
	const stages = materialStages({ data });
	if (stages.length !== 8 || data.textures.length !== 4)
		throw new Error("Invalid player material.");
	const [crop, pose, x, y, shade, expose, blend, icons] = stages;
	const clock = playerMotion({ animation: data.animation, layout, range });
	const graph = layerGraph({ width, height });
	const screen = {
		u_ScreenParams: screenParams({ width, height }),
	};
	const spectrum = { u_spectrumPos: "vec3(qClock.zw,qExtra.x)" };
	// The rounded cover is stored top-down. A one-level error in near-zero
	// alpha can become a bright fringe during shadow unpremultiplication.
	const cover = graph.stage({
		vertex: topDownQuad,
		source: fragment({ bytes: crop }),
		inputs: { u_albedo: 0 },
		uniforms: { ...screen, u_roundSize: 0.05 },
	});
	const card = graph.stage({
		source: topDownSampler({
			sampler: "u_albedo",
			source: fragment({
				bytes: pose,
				replace: { ...spectrum, u_offset: "qClock.xy" },
			}),
		}),
		inputs: { u_albedo: cover },
		uniforms: { u_scale: 0.71, u_size: size },
		clock,
	});
	const soften = ({ layer, strength }: { layer: number; strength: number }) =>
		gaussianPass({
			graph,
			width,
			height,
			layer,
			x,
			y,
			strength,
			maximum: strength,
		});
	const shadow = soften({ layer: card, strength: 20 });
	const shaded = graph.stage({
		source: fragment({ bytes: shade }),
		inputs: { transSquareTex: card, blurSquareTex: shadow },
		uniforms: screen,
	});
	const exposed = graph.stage({
		source: fragment({ bytes: expose }),
		inputs: { u_inputTexture: shaded },
		uniforms: { u_intensity: brightness },
	});
	const background = soften({ layer: 0, strength: blur });
	const composite = graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { blurBackgroundTex: background, exposureSquareTex: exposed },
		uniforms: shift,
	});
	const trace = graph.stage({
		source: restingTrace,
		width: 1000,
		height: 1000,
		inputs: {},
		uniforms: {},
	});
	const layer = graph.stage({
		source: fragment({ bytes: icons, replace: spectrum }),
		inputs: {
			bgTex: composite,
			spectrumTex: trace,
			circleTex: -1,
			highTex: -2,
			hzTex: -3,
			playTex: -4,
		},
		uniforms: { ...screen, ...layout.icons, ...shift, u_size: size },
		clock,
	});
	graph.stage(sourceOverStage({ layer }));
	return graph;
}
export function openPlayer({ ...session }: LayerSession) {
	return openLayerSession({
		...session,
		graph: playerGraph(session),
		timing: { duration: 5 },
		premultiply: "*",
	});
}
