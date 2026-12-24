import type { LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import {
	SEEK_LIGHTING_PRESETS,
	type LightingKind,
} from "./seek-lighting-presets.js";
import { sourceOverStage } from "./source-composite.js";

type Inputs = Pick<LayerSession, "width" | "height" | "values"> & {
	shaders: readonly Buffer[];
};
type Clock = ({
	seconds,
	duration,
}: {
	seconds: number;
	duration: number;
}) => number[];
type Graph = { passes: Stage[]; clock: Clock };
export function isLighting(kind: string): kind is LightingKind {
	return SEEK_LIGHTING_PRESETS.some((entry) => entry.kind === kind);
}
function screen({ width, height }: Pick<Inputs, "width" | "height">) {
	return { u_ScreenParams: [width, height, 1 / width, 1 / height] };
}
function bokeh({ width, height, values, shaders }: Inputs): Graph {
	const [size, density, light, speed, filterIns = 1] = values;
	const [horizontal, vertical, lens, present] = shaders;
	const rate = speed === undefined ? 1 : 0.5 + 1.5 * speed;
	const numIntensity = 0.5 + 0.5 * (size ?? 1);
	const noiseIns = density === undefined ? -0.1 : 0.55 * (1 - density);
	const reduced = {
		width: Math.max(1, Math.floor(width * 0.55)),
		height: Math.max(1, Math.floor(height * 0.55)),
	};
	const replace = { timeIntensity: "qClock.x" };
	const source = fragment({ bytes: lens, replace });
	const uniforms = {
		blurIntensity: size === undefined ? 1 : 13 * numIntensity,
		lightIns: light === undefined ? 1 : 1.25 * light,
		...screen(reduced),
	};
	// The material switches its lens targets to full size once the opening fades away.
	const resolve =
		fragment({ bytes: present }).replace(
			"void main()",
			"uniform sampler2D detail;\nvoid drawBokeh()"
		) +
		"\nvoid main(){ if(qClock.x<.01)pixel=texture(detail,vUv);else drawBokeh();}";
	return {
		passes: [
			{
				source: fragment({ bytes: horizontal, replace }),
				inputs: { inputTexture: 0 },
				uniforms: {
					numIntensity,
					horzR: density === undefined ? 0.5 : 2 - 1.5 * density,
					blurIns: 1,
					...screen({ width, height }),
				},
			},
			{
				source: fragment({ bytes: vertical, replace }),
				inputs: { inputTexture: 1, filterTex: -1, noiseTex: -2 },
				uniforms: {
					vertR: 0.5,
					numIntensity,
					noiseIns,
					blurIns: density === undefined ? 1 : noiseIns,
					filterIns,
					...screen({ width, height }),
				},
			},
			{ source, inputs: { u_albedo: 2 }, uniforms, ...reduced },
			{ source, inputs: { u_albedo: 3 }, uniforms, ...reduced },
			{ source: resolve, inputs: { u_albedo: 4, detail: 2 }, uniforms: {} },
		],
		clock: ({ seconds }) => [Math.max(0, 1 - (seconds * rate) / 1.75) ** 4],
	};
}
function timerColor({ values }: Pick<Inputs, "values">) {
	const [, , , , , hue = 0, sat = 1, value = 1] = values;
	if (hue < 0.01) return [sat * value, sat * value, sat * value, 1];
	const h = (6 * (hue - 0.01)) / 0.99;
	const s = (sat - 0.01) / 0.99;
	const v = (value - 0.01) / 0.99;
	const channels = [0, 4, 2].map((offset) => {
		const k = (h + offset) % 6;
		return v * (1 - s * Math.max(0, Math.min(1, k - 1, 5 - k)));
	});
	return [...channels, 1];
}
function timeline({ width, height, values, shaders }: Inputs): Graph {
	const [selector = 0.5, u_timeScale = 0.75, range = 0.95, x = 0.5, y = 0.12] =
		values;
	const font =
		selector <= 0.2
			? "Helvetica"
			: selector <= 0.4
				? "Tronica"
				: selector <= 0.6
					? "Barlow"
					: selector <= 0.8
						? "Zapfino"
						: "Soap";
	const resolution = width >= 640 ? 128 : width >= 320 ? 64 : 32;
	const textures = SEEK_LIGHTING_PRESETS.find(
		(p) => p.kind === "timeline-display"
	)?.textures;
	const index = textures?.findIndex(
		(t) => t.name === font + "_" + resolution + ".png"
	);
	if (index === undefined || index < 0)
		throw new Error("Missing timer glyphs.");
	const source = fragment({
		bytes: shaders[0],
		replace: {
			u_progress: "qClock.x",
			u_duration: "qClock.y",
			u_time2Length: "qClock.z",
		},
	}).replace(
		/uniform\s+int\s+u_isDisplayHour\s*;/,
		"\n#define u_isDisplayHour int(qClock.w)\n"
	);
	return {
		passes: [
			{
				source,
				inputs: { u_inputTex: 0, u_fontTex: -1 - index, u_pointTex: -16 },
				uniforms: {
					u_timePos: [2 * x - 1, 0.55 * (1 - 2 * y)],
					u_timeScale,
					u_color: timerColor({ values }),
					...screen({ width, height }),
				},
			},
		],
		clock: ({ seconds, duration }) => {
			const length = Math.max(3, duration);
			const hours = length >= 3600;
			return [
				Math.min(seconds, length),
				length,
				range + ((1 - range) * height) / width / (hours ? 3.3 : 5.1),
				Number(hours),
			];
		},
	};
}
function projector({ width, height, values, shaders }: Inputs): Graph {
	const [rate, filiterHow = 0.8, lightIns = 0.8] = values;
	const speed = rate === undefined ? 2 : 1 + 3 * rate;
	const [project, extract, vertical, horizontal, vertex] = shaders;
	const size = screen({ width, height });
	return {
		passes: [
			{
				...pairedShaders({
					fragment: project,
					vertex,
					replace: {
						iTime: "qClock.x",
						firstIn: "qClock.y",
						myBlurStep: "qClock.zw",
					},
				}),
				inputs: { inputImageTexture: 0, myfilter: -1 },
				uniforms: {
					progressTime: 3,
					speed,
					filiterHow,
					lightIns,
					lineWidth: 0.3,
					yuhua: 0.033,
					angleRu: 4.918,
					angleChu: 4.918,
					angle: 5.483,
					angle2: 5.549,
					...size,
				},
				sourceAlpha: true,
			},
			{
				source: fragment({ bytes: extract }),
				inputs: { inputImageTexture: 1 },
				uniforms: { width: 1, downIns: 0 },
			},
			{
				source: fragment({ bytes: vertical }),
				inputs: { inputImageTexture: 2 },
				uniforms: { blurStep: [0, 5], ...size },
			},
			{
				source: fragment({ bytes: horizontal }),
				inputs: { inputImageTexture: 3, oriImageTexture: 1 },
				uniforms: { blurStep: [5, 0], ...size },
			},
		],
		clock: ({ seconds }) => {
			const t = (seconds % 3) - 0.3;
			const span = 0.4 / speed;
			return [
				t,
				Number(seconds <= 2),
				t < span ? 0.2 + 2.4 * (1 - t / span) : 0,
				t > 2.7 - span ? 0.2 + (2.4 * (t - 2.7 + span)) / span : 0,
			];
		},
	};
}
function reflection({ width, height, values, shaders }: Inputs): Graph {
	const [centerLine = 0.5, rate, filterHow = 1, largeIns = 1, distortion = 1] =
		values;
	const [noise, stretch, reflect] = shaders;
	const dimensions = { inputWidth: width, inputHeight: height };
	// The active camera chain feeds stretched noise directly into the displacement pass.
	return {
		passes: [
			{
				source: fragment({ bytes: noise }),
				width: Math.max(1, Math.floor(width / 3)),
				height,
				inputs: {},
				uniforms: dimensions,
			},
			{
				source: fragment({ bytes: stretch }),
				inputs: { inputImageTexture: 1 },
				uniforms: { ...dimensions, xIns: 22.1, yIns: 6.8 },
			},
			{
				source: fragment({ bytes: reflect, replace: { iTime: "qClock.x" } }),
				sourceAlpha: true,
				inputs: { inputImageTexture: 0, myfilter: -1, noiseImageTexture: 2 },
				uniforms: {
					...dimensions,
					texOffset: 4.9 * distortion,
					powins: 1,
					speed: rate === undefined ? 1.8 : 0.5 + 2 * rate,
					centerLine,
					filterHow,
					largeIns,
				},
			},
		],
		clock: ({ seconds }) => [seconds],
	};
}
const builders: Record<LightingKind, (input: Inputs) => Graph> = {
	"water-reflection": reflection,
	"timeline-display": timeline,
	"opening-bokeh": bokeh,
	"film-projector": projector,
};
export function lightingGraph({
	kind,
	width,
	height,
	values,
	shaders,
}: Inputs & { kind: LightingKind }): Graph {
	const preset = SEEK_LIGHTING_PRESETS.find((p) => p.kind === kind);
	if (!preset || shaders.length !== 1 + (preset.stages?.length ?? 0))
		throw new Error("Missing lighting stages.");
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid lighting effect settings.");
	const { passes, clock } = builders[kind]({ width, height, values, shaders });
	passes.push(sourceOverStage({ layer: passes.length }));
	return {
		passes,
		clock: ({ seconds, duration }) =>
			clock({
				seconds: Math.round(seconds * 1e6) / 1e6,
				duration: Math.round(duration * 1e6) / 1e6,
			}),
	};
}
export function openLighting({
	kind,
	...session
}: LayerSession & { kind: LightingKind }) {
	const graph = lightingGraph({
		...session,
		kind,
		shaders: materialStages(session),
	});
	return openGraphSession({
		...session,
		...graph,
		premultiply: { name: "*", rounding: "byte" },
	});
}
