import { rawTime, pathPoints } from "./seek-collection-motion.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
	type GraphSession,
} from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { pairedShaders } from "./layer-vertex.js";
import { numbers, readAnimationLiteral } from "./animation-literal.js";
import { SEEK_COLLECTION_PRESETS } from "./seek-collection-presets.js";
export type CollectionKind = (typeof SEEK_COLLECTION_PRESETS)[number]["kind"];
export function isCollection(kind: string): kind is CollectionKind {
	return SEEK_COLLECTION_PRESETS.some((p) => p.kind === kind);
}
interface Settings {
	kind: CollectionKind;
	values: readonly (number | undefined)[];
	width: number;
	height: number;
}
interface Render extends Settings {
	shaders: Buffer[];
	animation?: Buffer | null;
}
const layouts = [
	[1, 0.045, 0.03, 5.9, 0.51, -0.38, 0.22],
	[2.35, 0, 0, 2.5, 0, 0, 0.5],
	[0.75, 0.03, 0.025, 4.3, 0.3, -0.2, 0.2],
	[1.3333, 0.06, 0.07, 4.5, 0.4, -0.3, 0.3],
	[0.5625, 0.02, 0.02, 2.4, 0.2, -0.2, 0.2],
	[1.77777, 0.08, 0.1, 3.9, 0.3, -0.3, 0.35],
	[0.47368, 0.01, 0.02, 1.7, 0.11, -0.18, 0.18],
	[2.1111, 0.11, 0.02, 2.1, 0.11, 0.02, 2.1],
] as const;
function tapeEdge({ bytes }: { bytes: Buffer }) {
	return (
		fragment({ bytes }).replace(
			"void main",
			"uniform sampler2D qImage;\nvoid edge"
		) +
		`
void main(){edge();pixel=mix(texture(qImage,vUv),pixel,pixel.a);}`
	);
}
function dv({ width, height, values, shaders }: Render) {
	const [filter = 0, sharp, noise] = values;
	const [grade, sharpen, grain, left, right, timer, shade, frame] = shaders;
	const ratio = width / height;
	const [, x, y, s, u, v, z] = layouts.reduce((a, b) =>
		Math.abs(ratio - b[0]) < Math.abs(ratio - a[0]) ? b : a
	);
	const size = { u_ScreenParams: [width, height] };
	const passes: Stage[] = [
		{
			source: fragment({ bytes: grade }),
			inputs: { inputImageTexture: 0, inputImageTexture2: -1 },
			uniforms: { uniAlpha: filter },
		},
		{
			source: fragment({ bytes: sharpen }),
			inputs: { inputImageTexture: 1 },
			uniforms: {
				passthrough: 0.79,
				amount: sharp === undefined ? 0 : 0.5 * sharp - 0.25,
			},
		},
		{
			source: fragment({ bytes: grain, replace: { uTime: "qClock.x" } }),
			inputs: { inputImageTexture: 2 },
			uniforms: { slider_value: noise === undefined ? 1 : 5 * noise },
		},
		{
			source: tapeEdge({ bytes: left }),
			inputs: { qImage: 3, _MainTex: -4 },
			uniforms: size,
		},
		{
			source: tapeEdge({ bytes: right }),
			inputs: { qImage: 4, _MainTex: -5 },
			uniforms: { ...size, _alpha: 0.8 },
		},
		{
			source: fragment({ bytes: timer, replace: { timestamp: "qExtra" } }),
			inputs: { timeTex: -2 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: shade }),
			inputs: { u_InputTex: 0, u_OutputTex: 5 },
			uniforms: {
				...size,
				border: [0.7, 100, 100, 100],
				houdu: 0.26,
				toumingdu: 8,
				borderCol: [0, 0.3, 0.5, 1],
			},
		},
		{
			source: fragment({ bytes: frame, replace: { uTime: "qClock.x" } }),
			inputs: { u_InputTex: 0, u_OutputTex: 7, leftupTex: -3, timeTex: 6 },
			uniforms: {
				...size,
				leftupSize: [297, 77],
				borderinfo: [0, 0, 0, 0.85],
				timeinfo: [x, y, s, 5.33],
				leftupinfo: [u * 0.1, v * 0.1, z * 0.1],
			},
		},
	];
	// The sharpen target clears to mid-gray before blending the transparent source.
	passes[0].source =
		passes[0].source.replace("void main", "void grade") +
		"\nvoid main(){grade();pixel.rgb*=pixel.a;}";
	passes[1].source =
		passes[1].source.replace("void main", "void edgesOnly") +
		"\nvoid main(){edgesOnly();pixel.rgb=pixel.rgb*pixel.a+.5*(1.-pixel.a);}";
	// The lower matte edge excludes pixel centers exactly on its boundary.
	passes[7].source = passes[7].source.replace(
		"step(space, uv0.y)",
		"step(space+1e-7,uv0.y)"
	);
	passes[6].sourceAlpha = true;
	passes[7].sourceAlpha = true;
	passes.push(sourceOverStage({ layer: 8 }));
	return {
		passes,
		premultiply: "*",
		extendedClock: true,
		clock: ({ seconds }: { seconds: number }) => {
			const t = rawTime({ seconds });
			return [
				t,
				0,
				0,
				0,
				Math.floor(t / 3600),
				Math.floor(t / 60) % 60,
				Math.floor(t) % 60,
				Math.floor(t * 100),
			];
		},
	};
}
function windowEffect({ width, height, values, shaders, animation }: Render) {
	if (!animation) throw new Error("Missing camera motion.");
	const text = animation.toString("utf8");
	const foreground = pathPoints({ name: "IMG2", text });
	const background = pathPoints({ name: "IMG1", text });
	const [filter = 0, intensity = 0.6] = values;
	const amount =
		intensity < 0.6 ? intensity / 0.6 : 1 + (intensity - 0.6) * 1.25;
	const src = fragment({ bytes: shaders[2] }).replace(
		"void main",
		"void sprite"
	);
	const passes: Stage[] = [
		{
			source: fragment({ bytes: shaders[0] }),
			inputs: { u_lut: -1, u_src: 0 },
			uniforms: { u_intensity: filter },
		},
		{
			source:
				src.replace(
					"#define v_uv vUv",
					"#define v_uv ((vUv-qClock.xy)/qClock.zw+.5)"
				) +
				`
void main(){sprite();if(any(greaterThan(abs(v_uv-.5),vec2(.5))))pixel=vec4(0.);}`,
			inputs: { _MainTex: 1 },
			uniforms: { u_opacity: 1 },
		},
		{
			source: fragment({ bytes: shaders[1] }),
			inputs: { u_src: -2 },
			uniforms: { u_step_x: 1 / width, u_step_y: 0, u_intensity: 0 },
		},
		{
			source:
				src.replace(
					"#define v_uv vUv",
					"#define v_uv ((vUv-qExtra.xy)/qExtra.zw*vec2(1.,-1.)+.5)"
				) +
				`
uniform sampler2D qImage;
void main(){sprite();if(any(greaterThan(abs(v_uv-.5),vec2(.5))))pixel=vec4(0.);pixel+=texture(qImage,vUv)*(1.-pixel.a);}`,
			inputs: { qImage: 2, _MainTex: 3 },
			uniforms: { u_opacity: 1 },
		},
	];
	passes.push(sourceOverStage({ layer: 4 }));
	return {
		passes,
		extendedClock: true,
		clock: ({ seconds }: { seconds: number }) => {
			// The authored transform stays frozen until the intensity event, including an explicit zero.
			if (values[1] === undefined)
				return [
					0.5 - (0.0002786477 * height) / (2 * width),
					0.54949119,
					0.90555555,
					0.90555555,
					0.5 + (0.0004920931 * height) / (2 * width),
					0.50104978,
					(0.57375 * height) / width,
					1.02,
				];
			const time = rawTime({ seconds });
			return [
				...background({
					time,
					intensity: amount,
					offset: width / height >= 15 / 9 ? -0.05 : 0,
				}),
				...foreground({ time, intensity: amount, offset: 0 }),
			];
		},
	};
}
function lamp({ width, height, shaders, animation, values }: Render) {
	if (!animation) throw new Error("Missing flash shutter.");
	const text = animation.toString("utf8");
	const tables = ["clipname_idx3", "clipname_idx2", "clipname_idx1"].map(
		(name) => numbers(readAnimationLiteral({ name, text }))
	);
	if (tables.some((entries) => !entries.length))
		throw new Error("Missing flash sequence indices.");
	const [first, second, shift, filter, low, mid, high, alpha, vertex] = shaders;
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const passes: Stage[] = [first, second].map((bytes, index) => ({
		...pairedShaders({
			fragment: bytes,
			vertex,
			replace: { uScale: "qClock.x" },
		}),
		...half,
		inputs: { inputImageTexture: index },
		uniforms: {
			texelWidthOffset: index ? 0 : 2 / width,
			texelHeightOffset: index ? 2 / height : 0,
		},
	}));
	passes.push(
		{
			source: fragment({ bytes: shift }),
			inputs: { inputImageTexture: 2 },
			uniforms: {},
		},
		{
			source: fragment({ bytes: filter }),
			inputs: { inputImageTexture: 3, inputImageTexture2: -1 },
			uniforms: { uniAlpha: 1 },
		},
		{
			source: fragment({ bytes: low }),
			inputs: { inputImageTexture: 4, _MainTex: -2 },
			uniforms: { alphaFactor: 1 },
		},
		{
			source: fragment({ bytes: mid }),
			inputs: { inputImageTexture: 5, _MainTex: -3 },
			uniforms: { alphaFactor: 1 },
		},
		{
			source: fragment({ bytes: high }),
			inputs: { inputImageTexture: 6, _MainTex: -4 },
			uniforms: {
				alphaFactor: 0.87,
				blendMode: 1021,
				baseTexWidth: width,
				baseTexHeight: height,
				fullBlendTexSize: [360, 640],
				clockwise: 0,
			},
		},
		{
			source: fragment({ bytes: alpha }),
			inputs: { u_InputTex: 0, u_OutputTex: 7 },
			uniforms: {},
		}
	);
	passes[7].sourceAlpha = true;
	passes.push(sourceOverStage({ layer: 8 }));
	const speed = 0.5 + 1.5 * (values[0] ?? 0.33);
	return {
		passes,
		clock: ({ seconds }: { seconds: number }) => {
			const time = rawTime({ seconds });
			return [time <= 1 ? 0.6 : Math.max(0, 0.75 * (1.8 - time))];
		},
		indices: ({ seconds }: { seconds: number }) => {
			const time = rawTime({ seconds }) * speed;
			const index = Math.floor(time * 16);
			return tables.map((table, slot) => {
				const item = table[index % table.length];
				if (!item || (time < 1.8 && slot !== 1)) return 0;
				return item - [10, 7, 0][slot];
			});
		},
	};
}

export function filmLayout({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const ratio = width / height;
	const index =
		ratio < 0.65625
			? 0
			: ratio < 0.875
				? 1
				: ratio < 7 / 6
					? 2
					: ratio < 14 / 9
						? 3
						: 4;
	const landscape = index > 2;
	const side = landscape ? height : width;
	const category = Math.min(index, 4 - index);
	const length = side * [4.020833, 3.232222, 2.54][category];
	const frameSize = landscape ? [length, height] : [width, length];
	const imageSize = landscape ? [length / 3, height] : [width, length / 3];
	const spotWidth = side * [1.1, 0.8, 0.84][category];
	const spotHeight = (length / 3) * [1, 0.97, 1.18][category];
	// Both layers share the same pivot and position in the scene.
	const spotPosition = landscape
		? [0.5, 0.09]
		: [category === 0 ? 0.88 : 0.91, 0.5];
	const angle = landscape ? -90 : 0;
	const origin = landscape ? [0, height] : [0, 0];
	return {
		landscape,
		length,
		side,
		frameSize,
		imageSize,
		spots: {
			u_screen_size: imageSize,
			u_spot1_size: [spotWidth, spotWidth / 0.75],
			u_spot2_size: [spotHeight * 0.75, spotHeight],
			u_spot1_position: spotPosition,
			u_spot2_position: spotPosition,
			u_spot1_anchor: [1, 0.5],
			u_spot2_anchor: [1, 0.5],
			u_spot1_angle: angle,
			u_spot2_angle: angle,
		},
		border: {
			u_screen_size: [width, height],
			u_image_size: imageSize,
			u_frame_size: frameSize,
			u_fg1_size: [side * 0.045926, landscape ? width : height],
			u_fg2_size: [side, side * 0.17037],
			u_fg1_position: origin,
			u_fg2_position: origin,
			u_fg1_anchor: [0, 0],
			u_fg2_anchor: [0, 0],
			u_fg1_angle: angle,
			u_fg2_angle: angle,
		},
	};
}
function film({ width, height, values, shaders, animation }: Render) {
	if (!animation) throw new Error("Missing film motion.");
	const motion = numbers(
		readAnimationLiteral({ name: "MOTION", text: animation.toString("utf8") })
	);
	if (motion.length !== 32) throw new Error("Invalid film motion.");
	const layout = filmLayout({ width, height });
	const [iw, ih] = layout.imageSize;
	const size = {
		width: Math.max(1, Math.floor(iw)),
		height: Math.max(1, Math.floor(ih)),
	};
	const [crop, spots, blend, filter, vcrop, vspots, vblend] = shaders;
	const [opacity = 1, speed = 0.5, grade = 1] = values;
	const passes: Stage[] = [
		{
			source: fragment({ bytes: filter }),
			inputs: { u_src: 0, u_lut: -1 },
			uniforms: { u_intensity: grade },
		},
		{
			...pairedShaders({ fragment: crop, vertex: vcrop }),
			...size,
			inputs: { u_src: 1 },
			uniforms: { u_src_aspect: width / height, u_dst_aspect: iw / ih },
		},
		{
			...pairedShaders({ fragment: spots, vertex: vspots }),
			...size,
			inputs: { u_base: 2, u_spot1: -2, u_spot2: -3 },
			uniforms: { ...layout.spots, u_opacity: opacity },
		},
		{
			...pairedShaders({
				fragment: blend,
				vertex: vblend,
				replace: {
					u_image_position: "qClock.xy",
					u_frame_position: "qClock.xy",
				},
			}),
			inputs: { u_image: 3, u_frame: -6, u_fg1: -5, u_fg2: -4 },
			uniforms: layout.border,
		},
		sourceOverStage({ layer: 4 }),
	];
	const frameAt = ({ seconds }: { seconds: number }) =>
		speed === 0 ? 0 : rawTime({ seconds }) * (speed + 0.5) * 16;
	return {
		passes,
		nearestAspect: true,
		clock: ({ seconds }: { seconds: number }) => {
			const time = Math.min(motion.length - 1, frameAt({ seconds }));
			const start = Math.floor(time);
			const from = motion[start];
			const position = from + (motion[Math.ceil(time)] - from) * (time - start);
			const delta =
				(layout.side * 0.151111) / 2 -
				((position - motion[0]) / 2909) * layout.length;
			return [
				width / 2 + (layout.landscape ? delta : 0),
				height / 2 + (layout.landscape ? 0 : delta),
			];
		},
		indices: ({ seconds }: { seconds: number }) => {
			const frame = Math.floor(frameAt({ seconds }));
			const id = frame >= 32 ? 0 : frame;
			return [id, id, id, id, 0];
		},
	};
}

export function collectionGraph(options: Render) {
	switch (options.kind) {
		case "film-five":
			return film(options);
		case "flash-lamp":
			return lamp(options);
		case "moving-window":
			return windowEffect(options);
		case "analog-dv":
			return dv(options);
	}
}
export function openCollection({
	kind,
	values,
	...session
}: GraphSession & Settings) {
	const { width, height, data } = session;
	return openGraphSession({
		...session,
		...collectionGraph({
			kind,
			values,
			width,
			height,
			shaders: materialStages({ data }),
			animation: data.animation,
		}),
	});
}
