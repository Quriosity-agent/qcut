import { sourceOverStage } from "./source-composite.js";
import { SEEK_CASSETTE_PRESETS } from "./seek-cassette-presets.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import type { LayerSession } from "./layer-session.js";
export type CassetteKind = (typeof SEEK_CASSETTE_PRESETS)[number]["kind"];
export function isCassette(kind: string): kind is CassetteKind {
	return SEEK_CASSETTE_PRESETS.some((profile) => profile.kind === kind);
}

export function cassetteTarget({
	kind,
	width,
	height,
	intensity = 1,
}: {
	kind: CassetteKind;
	width: number;
	height: number;
	intensity?: number;
}) {
	if (
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width < 1 ||
		height < 1 ||
		!Number.isFinite(intensity) ||
		intensity < 0 ||
		intensity > 1
	)
		throw new RangeError("Invalid DV render target.");
	if (kind === "cassette-glitch") return { width, height };
	const size = (p: number) => Math.max(1, Math.trunc(p));
	if (kind === "cassette-variable") {
		return {
			width: size(width * (1 + ((348 - 720) / 720) * intensity)),
			height: size(height * (1 + ((619 - 1280) / 1280) * intensity)),
		};
	}
	const side = Math.max(width, height);
	const scale = (side > 1000 ? ((side * 440) / 1000) * 1.1 : 440) / side;
	return { width: size(width * scale), height: size(height * scale) };
}

const borderRatios = [1, 0.75, 1.3333, 0.5625, 1.77777, 2.11111, 0.47368421];
export function cassetteBorder({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const ratio = width / height;
	let best = 0;
	for (const [i, value] of borderRatios.entries()) {
		if (Math.abs(ratio - value) < Math.abs(ratio - borderRatios[best]))
			best = i;
	}
	return -2 - best;
}

export function cassetteSettings({
	kind,
	values,
}: {
	kind: CassetteKind;
	values: LayerSession["values"];
}) {
	const [a, b, c, d, e] = values;
	const variable = kind === "cassette-variable";
	const glitch = kind === "cassette-glitch";
	const rate = variable || glitch ? a : b;
	const intensity = variable ? (b ?? 1) : glitch ? (d ?? 1) : 1;
	return {
		// This seek clock scales the microsecond timestamp before conversion to a texture index.
		speed: rate === undefined ? 1 : 0.5 + 1.5 * rate,
		intensity,
		filter: c ?? 1,
		blur: glitch ? (b ?? 1) : variable ? intensity : 1,
		sharpness: variable || glitch ? 1.5 : 5 * (d ?? 0.5),
		radius: a === undefined ? 0 : Math.trunc(5 * a),
		horizontal: e === undefined ? 0.2 : (e - 0.5) * 2,
	};
}

export function openCassette({
	kind,
	...session
}: LayerSession & { kind: CassetteKind }) {
	const { values, width, height } = session;
	const variable = kind === "cassette-variable";
	const glitch = kind === "cassette-glitch";
	const dual = kind === "cassette-dual";
	const classic = !variable && !glitch;
	const { speed, blur, intensity, filter, sharpness, radius, horizontal } =
		cassetteSettings({ kind, values });
	const target = cassetteTarget({ kind, width, height, intensity });
	const size = variable
		? { imageWidth: 720, imageHeight: 1280 }
		: { imageWidth: target.width, imageHeight: target.height };
	const shaders = materialStages(session);
	const passes: Stage[] = [];
	function pass({
		inputs,
		uniforms = {},
		down = false,
		replace,
	}: {
		inputs: Stage["inputs"];
		uniforms?: Stage["uniforms"];
		down?: boolean;
		replace?: Record<string, string>;
	}) {
		const bytes = shaders[passes.length];
		if (!bytes) throw new Error("Missing DV shader.");
		return passes.push({
			source: fragment({ bytes, replace }),
			inputs,
			uniforms,
			...(down ? target : {}),
		});
	}
	// Both sharpen passes read the second blur. An intervening color pass is overwritten.
	const blurUniforms = {
		...size,
		blurRadius: 1,
		...(classic ? { u_BLURSTEP: radius } : { u_intensity: blur }),
	};
	const step = classic ? 1 : 2;
	const x = pass({
		inputs: { inputImageTexture: 0 },
		down: true,
		uniforms: { ...blurUniforms, blurStep: [step, 0] },
	});
	const y = pass({
		inputs: { inputImageTexture: x },
		down: true,
		uniforms: { ...blurUniforms, blurStep: [0, step] },
	});
	const sharpen = {
		...size,
		blurRadius: 2,
		u_intensity: variable ? intensity : 1,
	};
	const low = pass({
		inputs: { inputImageTexture: y },
		down: true,
		uniforms: { ...sharpen, blurStep: [1, 0] },
	});
	let layer = pass({
		inputs: { inputImageTexture: low, firstBlurTexture: y },
		uniforms: { ...sharpen, blurStep: [0, 1], sharpness },
	});
	if (glitch) {
		const grade = pass({
			inputs: {
				inputImageTexture: layer,
				maomaofilter: -1,
				biankuang: cassetteBorder({ width, height }),
			},
			uniforms: { inputWidth: 720, inputHeight: 1280, k: filter },
		});
		pass({
			inputs: { inputImageTexture: grade, _MainTex: -9, oriInput: 0 },
			uniforms: {
				GLITCH: 0.0599,
				swing: 5,
				yStep: 40,
				intensity,
				horzIntensity: horizontal,
			},
			replace: { timer: "qClock.x" },
		});
	} else {
		const side = dual ? 320 : 360;
		const decoration = {
			direction: [-2, 0],
			fullBlendTexSize: [side, side],
			baseTexWidth: variable ? 720 : width,
			baseTexHeight: variable ? 1280 : height,
			...(variable ? { angle: 0, UVsacle: 1 } : {}),
		};
		for (const image of dual ? [-2, -3] : [-2]) {
			layer = pass({
				inputs: { inputImageTexture: layer, _MainTex: image },
				uniforms: decoration,
			});
		}
		const grade = pass({
			inputs: {
				inputImageTexture: layer,
				inputImageTexture2: -1,
				...(variable ? { inputImageTexture3: 0 } : {}),
			},
			uniforms: { k: filter },
		});
		if (!variable) pass({ inputs: { u_InputTex: 0, u_OutputTex: grade } });
	}
	if (classic) passes[passes.length - 1].sourceAlpha = true;
	passes.push(sourceOverStage({ layer: passes.length }));
	return openGraphSession({
		...session,
		passes,
		streamSpeed: speed,
		premultiply: { name: "*", rounding: "byte" },
		clock: ({ seconds }) => [
			Math.floor(((Math.round(seconds * 1e6) / 1e6) * speed) / 0.05) / 40,
		],
	});
}
