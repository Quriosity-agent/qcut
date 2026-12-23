import { ease } from "./seek-keyframes.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
	type GraphSession,
} from "./seek-graph.js";
import type { SeekLightKind } from "./seek-light-presets.js";

interface LightSettings {
	kind: SeekLightKind;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	frameRate: number;
}

function zoomScale({
	seconds,
	frameRate,
}: {
	seconds: number;
	frameRate: number;
}) {
	const period = 5.05;
	const start = Math.floor(seconds / period) * period;
	let phase = seconds - start;
	// The renderer holds the last evaluated frame after the 100 ms pause.
	if (phase > 3.1 && frameRate > 0)
		phase = Math.floor((start + 3.1) * frameRate + 1e-7) / frameRate - start;
	return 1 + Math.sin((Math.max(0, Math.min(phase, 3)) * Math.PI) / 6);
}

function mermaidClock({
	text,
	speed,
	frameRate,
}: {
	text: string;
	speed: number;
	frameRate: number;
}) {
	function table({ name, count }: { name: string; count: number }) {
		const content = text.split("local " + name + " = {")[1]?.split(/\r?\n}/)[0];
		const values = content?.match(/-?\d+\.?\d*(?:e[+-]?\d+)?/gi)?.map(Number);
		if (values?.length !== count || !values.every(Number.isFinite))
			throw new Error("Invalid chromatic motion track.");
		return values;
	}
	const move = table({ name: "move", count: 124 });
	const alpha = table({ name: "alpha", count: 62 });
	const offset = table({ name: "shift_c", count: 62 });
	let previous = Number.NEGATIVE_INFINITY;
	return ({ seconds }: { seconds: number }) => {
		const i =
			Math.floor(Math.max(0, seconds) * 16 * (0.5 + 1.5 * speed)) %
			alpha.length;
		// Outside the projected quad, preserve the last covered texel only during linear playback.
		const delta = (seconds - previous) * frameRate;
		const retain =
			frameRate > 0 &&
			seconds > 0 &&
			(Math.abs(delta - 1) < 0.001 || seconds === previous);
		previous = seconds;
		return [move[2 * i], move[2 * i + 1], offset[i], alpha[i], Number(retain)];
	};
}

// The pinned vertex shader computes the symmetric 9-tap Gaussian offsets.
function blurSource({ bytes }: { bytes: Buffer }) {
	const offsets = [1.45843, 3.403985, 5.351806, 7.30294];
	const samples = [0, ...offsets.flatMap((distance) => [distance, -distance])]
		.map(
			(offset, i) =>
				`blurCoordinates[${i}]=vUv+delta*(${(offset * 0.07).toFixed(10)});`
		)
		.join("\n");
	return fragment({ bytes })
		.replace(
			/varying\s+vec2\s+blurCoordinates\[9\];/,
			"vec2 blurCoordinates[9];"
		)
		.replace(
			"void main() {",
			`void main() {vec2 delta=vec2(texelWidthOffset,texelHeightOffset);\n${samples}`
		);
}

export function lightGraph({
	kind,
	width,
	height,
	values,
	frameRate,
	fragments,
	animation,
}: LightSettings & { fragments: Buffer[]; animation?: string }) {
	const [first, second, third] = fragments;
	const [a, b, c, d] = values;
	const passes: Stage[] = [];
	if (kind === "uneasy") {
		passes.push(
			{
				source: fragment({ bytes: first, replace: { scale: "qClock.x" } }),
				inputs: { inputImageTexture: 0 },
				uniforms: {},
			},
			{
				source: fragment({ bytes: second }),
				inputs: { inputImageTexture: 1, inputImageTexture2: -1 },
				uniforms: { uniAlpha: 1 },
			}
		);
		return {
			passes,
			clock: ({ seconds }: { seconds: number }) => [
				zoomScale({ seconds, frameRate }),
			],
		};
	}
	if (kind === "chromatic-open") {
		if (!third) throw new Error("Missing chromatic layers.");
		const size = { inputWidth: width, inputHeight: height };
		// The flow shader also has a function parameter named intensity. Keep the animated value local.
		const flow = fragment({ bytes: third, replace: { flag: "qClock.x" } })
			.replace("uniform float intensity;", "")
			.replace(/void main\(\)\s*\{/, "void warp() { float intensity=qClock.y;");
		passes.push(
			{
				source: fragment({ bytes: first }),
				inputs: { inputImageTexture: 0 },
				uniforms: {
					...size,
					fringing: 1,
					r_offset: 1,
					g_offset: 0.7,
					b_offset: 0.1,
					horizontalMove: 2 * (c ?? 1) - 1,
					verticalMove: ((2 * (b ?? 1) - 1) * width) / height,
				},
			},
			{
				source: fragment({ bytes: second }),
				inputs: { inputImageTexture: 1, inputImageTexture2: -1 },
				uniforms: {
					baseTexWidth: width,
					baseTexHeight: height,
					fullBlendTexSize: [725, 1280],
					alphaFactor: d ?? 1,
				},
			},
			{
				source:
					flow +
					"\nuniform sampler2D original;\nvoid main(){warp();pixel.a=texture(original,vUv).a;}",
				inputs: { inputImageTexture: 2, inputImageTexture2: -2, original: 0 },
				uniforms: size,
			}
		);
		const speed = 0.5 + 1.5 * (a ?? 1);
		const distortion = values[4] ?? 1;
		return {
			passes,
			premultiply: "inputImageTexture2",
			clock: ({ seconds }: { seconds: number }) => {
				const t = (Math.round(seconds * 1e6) / 1e6) * speed;
				if (t < 0.2) return [0, 0];
				if (t > 0.6) return [1, 0];
				const amount = ease({
					segment: { x1: 0, y1: 1.08, x2: 0.64, y2: 1 },
					progress: (t - 0.2) / 0.4,
				});
				return [1, (1 - amount) * distortion];
			},
		};
	}
	if (kind === "angel-rays") {
		const intensity = a ?? 1;
		passes.push(
			{
				source: fragment({ bytes: first }),
				inputs: { inputImageTexture: 0, blendTexture: -1 },
				uniforms: { blendMode: 15, alphaFactor: intensity },
			},
			{
				source: fragment({ bytes: second }),
				inputs: { inputImageTexture: 1 },
				uniforms: {
					strength: 0.6,
					density: intensity * 0.5,
					intensity,
					iTime: 0,
				},
			}
		);
		return {
			passes,
			premultiply: { name: "blendTexture", rounding: "floor" as const },
			clock: () => [],
		};
	}
	const source = fragment({
		bytes: first,
		replace: { shift_r: "qClock.z*red", shift_b: "-qClock.z*red" },
	})
		.replace(
			"#define textureCoordinate vUv",
			"uniform vec2 red; uniform float scale;\n#define textureCoordinate ((vUv-.5-.5*qClock.xy)/scale+.5)"
		)
		.replace(
			"float color_r",
			`if(any(greaterThan(abs(textureCoordinate-.5),vec2(.5)))){
 if (qExtra.x>0.) discard;
 pixel=vec4(0.);return;
 }
 float color_r`
		);
	passes.push({
		source,
		inputs: { inputImageTexture: 0 },
		uniforms: {
			scale: 1 + 0.5 * (d ?? 1),
			red: [4 * (b ?? 0.75) - 2, 2 - 4 * (c ?? 0.75)],
		},
	});
	const blur = blurSource({ bytes: second });
	for (const axis of [0, 1]) {
		passes.push({
			source: blur,
			inputs: { inputImageTexture: axis + 1 },
			uniforms: {
				texelWidthOffset: axis === 0 ? 2 / width : 0,
				texelHeightOffset: axis === 1 ? 2 / height : 0,
			},
			width: Math.max(1, Math.floor(width / 2)),
			height: Math.max(1, Math.floor(height / 2)),
		});
	}
	passes.push({
		source: fragment({ bytes: third, replace: { alpha: "qClock.w" } }).replace(
			/gl_FragColor\s*=\s*resultColor;/,
			"gl_FragColor=resultColor+srcColor*(1.-resultColor.a);"
		),
		inputs: { inputImageTexture: 3, inputImageTexture2: 0 },
		uniforms: {},
	});
	return {
		passes,
		extendedClock: true,
		clock: mermaidClock({ text: animation ?? "", speed: a ?? 0.33, frameRate }),
	};
}

export function openSeekLight({ ...args }: GraphSession & LightSettings) {
	const graph = lightGraph({
		...args,
		fragments: materialStages(args),
		animation: args.data.animation?.toString("utf8"),
	});
	return openGraphSession({ ...args, ...graph });
}
