import type { LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import { cassetteTarget } from "./seek-cassette.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import {
	SEEK_VINTAGE_PRESETS,
	type VintageKind,
} from "./seek-vintage-presets.js";
import { sourceOverStage } from "./source-composite.js";

type Inputs = Pick<LayerSession, "width" | "height" | "values"> & {
	shaders: readonly Buffer[];
};

export function isVintage(kind: string): kind is VintageKind {
	return SEEK_VINTAGE_PRESETS.some((entry) => entry.kind === kind);
}

function tapeScan({ width, height, values, shaders }: Inputs): Stage[] {
	const [, horizontal = 0.45, vertical = 0.4] = values;
	const [overlay, counter, grain, channels, alpha] = shaders;
	const size = {
		inputWidth: width,
		inputHeight: height,
		imgWidth: 621,
		imgHeight: 448,
		ratio: 1242,
	};
	return [
		{
			source: fragment({ bytes: overlay, replace: { time: "qClock.x" } }),
			inputs: { inputImageTexture: 0, leftdown: -1, rightup: -2 },
			uniforms: size,
		},
		{
			source: fragment({ bytes: counter }),
			inputs: { basic: 1, _MainTex: -3 },
			uniforms: size,
		},
		{
			source: fragment({ bytes: grain }),
			inputs: { basic: 2, _MainTex: -4 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: channels }),
			inputs: { inputImageTexture: 3 },
			uniforms: {
				horizon: 0.2 - 0.4 * horizontal,
				vertical: ((0.2 - 0.4 * vertical) * width) / height,
			},
		},
		{
			source: fragment({ bytes: alpha }),
			inputs: { u_InputTex: 0, u_OutputTex: 4 },
			uniforms: {},
		},
	];
}

function detailPasses({
	shaders,
	target,
	radius,
	sharpen,
}: {
	shaders: string[];
	target: { width: number; height: number };
	radius: number;
	sharpen: number;
}): Stage[] {
	const [x, y, low, detail] = shaders;
	const size = { imageWidth: target.width, imageHeight: target.height };
	// The detail pass expands the reduced image back to the original canvas.
	return [
		{
			source: x,
			inputs: { inputImageTexture: 0 },
			uniforms: { ...size, blurStep: [1, 0], blurRadius: radius },
			...target,
		},
		{
			source: y,
			inputs: { inputImageTexture: 1 },
			uniforms: { ...size, blurStep: [0, 1], blurRadius: radius },
			...target,
		},
		{
			source: low,
			inputs: { inputImageTexture: 2 },
			uniforms: { ...size, blurStep: [1, 0], blurRadius: 2 },
			...target,
		},
		{
			source: detail,
			inputs: { inputImageTexture: 3, firstBlurTexture: 2 },
			uniforms: {
				...size,
				blurStep: [0, 1],
				blurRadius: 2,
				sharpness: 10 * sharpen,
			},
		},
	];
}

function viewfinder({ width, height, values, shaders }: Inputs): Stage[] {
	const [, blur = 0.5, filter = 1, sharpen = 0.2] = values;
	const sources = shaders.map((bytes) => fragment({ bytes }));
	const [grain, grade, icons, timer, alpha] = sources.slice(4);
	const target = cassetteTarget({ kind: "cassette-classic", width, height });
	const dims = { baseTexWidth: width, baseTexHeight: height };
	return [
		...detailPasses({
			shaders: sources,
			target,
			radius: Math.trunc(3.2 * blur),
			sharpen,
		}),

		{
			source: grain,
			inputs: { inputImageTexture: 4, _MainTex: -5 },
			uniforms: { ...dims, fullBlendTexSize: [360, 360], direction: [0, 0] },
		},
		{
			source: grade,
			inputs: { inputImageTexture: 5, inputImageTexture2: -1 },
			uniforms: { k: filter },
		},
		{
			source: icons,
			inputs: {
				inputImageTexture: 6,
				_MainTex: -6,
				RightUpTexture: -2,
				LeftDownTexture: -3,
			},
			uniforms: {
				...dims,
				scale: 1.5,
				LUoffset: [-12, 0],
				RUoffset: [-14, 0],
				LDoffset: [-12, 6],
				smallWidth: 0.06,
			},
		},
		{
			source: timer,
			inputs: { inputImageTexture: 7, _MainTex: -7, propImageTexture: -4 },
			uniforms: { ...dims, scalerd: 1.5, RDoffset: [14, 6], smallWidth: 0.03 },
		},
		{ source: alpha, inputs: { u_InputTex: 0, u_OutputTex: 8 }, uniforms: {} },
	];
}

const vcrRatios = [0.5625, 0.75, 1, 1.3333, 1.77777, 2.35];
function vcrDisplay({ width, height, values, shaders }: Inputs): Stage[] {
	const [, sharpen = 0.3, filter = 1, horizontal = 0.6, vertical = 0.5] =
		values;
	const sources = shaders.map((bytes) => fragment({ bytes }));
	const [grade, icons, channels, roll, snow, shade, frame, alpha] =
		sources.slice(4);
	const side = Math.max(width, height);
	const scale = (side > 1000 ? ((side * 520) / 1000) * 1.1 : 520) / side;
	const target = {
		width: Math.max(1, Math.trunc(width * scale)),
		height: Math.max(1, Math.trunc(height * scale)),
	};
	const ratio = width / height;
	const distances = vcrRatios.map((k) => Math.abs(k - ratio));
	const layout = distances.indexOf(Math.min(...distances));
	const inset = [0, 0, 60, 100, 120, 200][layout];
	const shift = layout === 5 ? 60 : 0;
	const iconScale = 1 - layout * 0.1;
	// The printed time and playback labels split with the image. The outer bezel stays sharp.
	return [
		...detailPasses({ shaders: sources, target, radius: 1, sharpen }),
		{
			source: grade,
			inputs: { inputImageTexture: 4, filterTexture: -1 },
			uniforms: { uniAlpha: filter },
		},
		{
			source: icons,
			inputs: {
				inputImageTexture: 5,
				_MainTex: -11,
				RightUpTexture: -2,
				LeftDownTexture: -3,
			},
			uniforms: {
				baseTexWidth: width,
				baseTexHeight: height,
				rightupScale: iconScale,
				leftupScale: iconScale,
				leftdownScale: iconScale,
				rightupPosOffset: [-shift, inset],
				leftupPosOffset: [shift, inset],
				leftdownPosOffset: [shift, layout === 2 ? -90 : -inset],
			},
		},
		{
			source: channels,
			inputs: { inputImageTexture: 6 },
			uniforms: {
				horizon: 0.4 * horizontal - 0.2,
				vertical: ((0.4 * vertical - 0.2) * width) / height,
			},
		},
		{
			source: roll,
			inputs: { inputImageTexture: 7 },
			uniforms: { scrollHeight: 0.085, stretchRatio: 0.2 },
		},
		{
			source: snow,
			inputs: { inputImageTexture: 8, _MainTex: -12 },
			uniforms: {},
		},
		{
			source: shade,
			inputs: { inputImageTexture: 9, inputImageTexture1: -4 },
			uniforms: {},
		},
		{
			source: frame,
			inputs: { inputImageTexture: 10, normal916: -5 - layout },
			uniforms: { Ratio: 0 },
		},
		{ source: alpha, inputs: { u_InputTex: 0, u_OutputTex: 11 }, uniforms: {} },
	];
}

function pairedFilter({ vertex, bytes }: { vertex: Buffer; bytes: Buffer }) {
	const canonical = vertex
		.toString("utf8")
		.replace(/\ba_xy\b/g, "aPosition")
		.replace(/\ba_uv\b/g, "aTexCoord0");
	return pairedShaders({ fragment: bytes, vertex: Buffer.from(canonical) });
}

function blue({ width, height, values, shaders }: Inputs): Stage[] {
	const [sharpen = 0, blur = 1 / 3, luminance = 0, filter = 0] = values;
	const [
		edge,
		light,
		threshold,
		gaussian,
		blend,
		lut,
		border,
		edgeVertex,
		blurVertex,
	] = shaders;
	const blurPass = pairedFilter({ vertex: blurVertex, bytes: gaussian });
	const flipped = ({ bytes }: { bytes: Buffer }) =>
		fragment({ bytes }).replace(
			"#define v_uv vUv",
			"#define v_uv vec2(vUv.x,1.-vUv.y)"
		);
	const passes: Stage[] = [
		{
			...pairedFilter({ vertex: edgeVertex, bytes: edge }),
			inputs: { u_tex: 0 },
			uniforms: {
				u_step_x: 1 / width,
				u_step_y: 1 / height,
				u_intensity: 1,
				u_base_weight: 0.79,
				u_edge_weight: -0.25 + 0.5 * sharpen,
			},
		},
		{
			source: flipped({ bytes: light }),
			inputs: { u_dst: 1, u_src: -2 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: threshold }),
			inputs: { u_tex: 2 },
			uniforms: { u_threshold: 0.2 },
		},
	];
	for (const horizontal of [true, false, true, false]) {
		passes.push({
			...blurPass,
			inputs: { u_tex: passes.length },
			uniforms: {
				u_step_x: horizontal ? 1 / width : 0,
				u_step_y: horizontal ? 0 : 1 / height,
				u_intensity: 6 * blur,
			},
		});
	}
	const glow = passes.push({
		source: fragment({ bytes: blend }),
		inputs: { u_dst: 2, u_src: passes.length },
		uniforms: { u_opacity: luminance },
	});
	const grade = passes.push({
		source: fragment({ bytes: lut }),
		inputs: { u_tex: glow, u_lut: -1 },
		uniforms: { u_intensity: filter },
	});
	passes.push({
		source: flipped({ bytes: border }),
		inputs: { u_dst: grade, u_src: -3 },
		uniforms: {},
	});
	return passes;
}

function bokeh({ width, height, values, shaders }: Inputs) {
	const [, opacity = 1] = values;
	const [still, square, tall, alpha] = shaders.map((bytes) =>
		fragment({ bytes })
	);
	const passes: Stage[] = [15, 17, 9, 17, 21].map((blendMode, i) => ({
		source: i === 0 ? still : i === 2 ? tall : square,
		inputs: {
			inputImageTexture: i,
			[i === 0 ? "blendTexture" : "_MainTex"]: -i - 1,
		},
		uniforms: {
			baseTexWidth: width,
			baseTexHeight: height,
			fullBlendTexSize: [540, i === 2 ? 648 : 960],
			blendMode,
			alphaFactor: opacity,
		},
	}));
	passes.push({
		source: alpha,
		inputs: { u_InputTex: 0, u_OutputTex: 5 },
		uniforms: {},
	});
	return passes;
}

const builders = {
	"tape-scan": tapeScan,
	"dv-finder": viewfinder,
	"vcr-display": vcrDisplay,
	"retro-blue": blue,
	"heart-bokeh": bokeh,
};
export function vintageGraph({
	kind,
	width,
	height,
	values,
	shaders,
}: Inputs & { kind: VintageKind }) {
	const preset = SEEK_VINTAGE_PRESETS.find((entry) => entry.kind === kind);
	if (!preset || shaders.length !== preset.stages.length + 1)
		throw new Error("Missing vintage effect stages.");
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid vintage effect settings.");
	const passes = builders[kind]({ width, height, values, shaders });
	if (kind !== "retro-blue") passes[passes.length - 1].sourceAlpha = true;
	passes.push(sourceOverStage({ layer: passes.length }));
	const rate = values[0] ?? (kind === "heart-bokeh" ? 0.33 : undefined);
	const streamSpeed =
		kind === "retro-blue" || rate === undefined ? 1 : 0.5 + 1.5 * rate;
	return { passes, streamSpeed };
}

export function openVintage({
	kind,
	...session
}: LayerSession & { kind: VintageKind }) {
	const { passes, streamSpeed } = vintageGraph({
		...session,
		kind,
		shaders: materialStages(session),
	});
	return openGraphSession({
		...session,
		passes,
		streamSpeed,
		premultiply: { name: "*", rounding: "byte" },
		clock: ({ seconds }) =>
			kind === "tape-scan"
				? [(Math.round(seconds * 1e6) / 1e6) * streamSpeed]
				: [],
	});
}
