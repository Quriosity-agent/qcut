import type { OpticsKind } from "./seek-optics-presets.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type GraphSession,
	type Stage,
} from "./seek-graph.js";

const ratios = [
	[0.4737, 0.7, 2.8],
	[0.5625, 0.7, 2.8],
	[0.6667, 0.9, 2.6],
	[0.75, 1, 2.5],
	[0.8, 1, 2.5],
	[1, 1.4, 2.1],
	[1.25, 1, 2.5],
	[1.3333, 1, 2.5],
	[1.5, 0.9, 2.6],
	[1.77777, 0.7, 2.8],
	[2.11111, 0.7, 2.8],
] as const;
export function stripScale({
	width,
	height,
	size = 1,
}: {
	width: number;
	height: number;
	size?: number;
}) {
	const ratio = width / height;
	const [, base, gain] = ratios.reduce((a, b) =>
		Math.abs(ratio - b[0]) < Math.abs(ratio - a[0]) ? b : a
	);
	return base + (1 - size) * gain;
}
const directions = [
	[-1, -1],
	[-1, 1],
	[1, 1],
	[1, -1],
	[0, 0],
	[1, -1],
	[1, 1],
	[-1, 1],
	[-1, -1],
	[0, 0],
] as const;
export function stripClock({
	seconds,
	speed = 0,
}: {
	seconds: number;
	speed?: number;
}) {
	const [x, y] = directions[Math.floor(seconds * 8) % directions.length];
	return [x * 0.004, y * 0.004, (seconds * speed * 2) % 1];
}
interface OpticsSettings {
	kind: OpticsKind;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}
function composite({
	source,
	strip = false,
}: {
	source: string;
	strip?: boolean;
}) {
	// The strip is premultiplied. The radial lens also fades the composite by its coverage.
	return (
		source.replace("void main", "void drawLens") +
		`
uniform sampler2D qOriginal;
void main(){
 drawLens();
 vec4 base=texture(qOriginal,vUv);
 vec3 over=pixel.rgb+base.rgb*(1.-pixel.a);
 pixel=vec4(${strip ? "over" : "mix(base.rgb,over,pixel.a)"},base.a);
}`
	);
}
export function opticsGraph({
	kind,
	width,
	height,
	values,
	fragments,
}: OpticsSettings & { fragments: Buffer[] }): Stage[] {
	const strip = kind === "fisheye-strip";
	if (fragments.length !== (strip ? 2 : 3))
		throw new Error("Invalid lens stage count.");
	const [first, filter = 1, third, fourth, fifth] = values;
	const size = { inputWidth: width, inputHeight: height };
	const passes: Stage[] = [
		{
			source: fragment({ bytes: fragments[0] }),
			uniforms: { uniAlpha: filter },
			inputs: { inputImageTexture: 0, inputImageTexture2: -1 },
		},
	];
	if (strip) {
		passes.push({
			source: composite({
				strip,
				source: fragment({
					bytes: fragments[1],
					replace: { direction: "qClock.xy", offset: "qClock.z" },
				}),
			}),
			inputs: { inputImageTexture: 1, _MainTex: -2, qOriginal: 0 },
			uniforms: {
				...size,
				fullBlendTexSize: [1000, 1000],
				range: 1 / (third === undefined ? 0.9 : 0.7 + third * 0.6),
				R: 0.5,
				count: stripScale({ width, height, size: fourth }),
				value: 0.1 + 4.5 * (fifth ?? 0),
			},
		});
		return passes;
	}
	// Saved material values differ from moving a slider to its displayed default.
	passes.push({
		source: fragment({ bytes: fragments[1] }),
		inputs: { inputImageTexture: 1, inputImageTexture2: 0 },
		uniforms: {
			...size,
			R: 0.4875,
			value: third === undefined ? 0.1 : 0.002 + 3.6 * third,
		},
	});
	passes.push({
		source: composite({ source: fragment({ bytes: fragments[2] }) }),
		inputs: { inputImageTexture: 2, inputImageTexture1: 0, qOriginal: 0 },
		uniforms: {
			...size,
			R: 1.3,
			p: 1,
			alpha: first ?? 1,
			value: fourth === undefined ? 4.5 : 13 + 2 * fourth,
			distortion:
				fifth === undefined ? 203.2 : 300 - 290 * Math.sqrt(0.9 * fifth),
		},
	});
	return passes;
}
export function openOptics({
	kind,
	values,
	...settings
}: GraphSession & OpticsSettings) {
	const { width, height, data } = settings;
	const passes = opticsGraph({
		kind,
		values,
		width,
		height,
		fragments: materialStages({ data }),
	});
	return openGraphSession({
		...settings,
		passes,
		premultiply: "outline",
		clock: ({ seconds }) =>
			kind === "fisheye-strip" ? stripClock({ seconds, speed: values[0] }) : [],
	});
}
