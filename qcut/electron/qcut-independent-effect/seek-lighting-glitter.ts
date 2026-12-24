import type { LayerSession } from "./layer-session.js";
import {
	fragment,
	historyStep,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

import {
	SEEK_GLITTER_PRESETS,
	type GlitterKind,
} from "./seek-lighting-animated-presets.js";

export function isGlitter(kind: string): kind is GlitterKind {
	return kind === SEEK_GLITTER_PRESETS[0].kind;
}

type Inputs = Pick<
	LayerSession,
	"width" | "height" | "values" | "frameRate"
> & { shaders: readonly Buffer[] };

export function glitterGraph({
	width,
	height,
	values,
	frameRate,
	shaders,
}: Inputs) {
	if (shaders.length !== 1 + SEEK_GLITTER_PRESETS[0].stages.length)
		throw new Error("Missing glitter stages.");
	if (
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid glitter effect settings.");
	const [capture, average, sparkle, output] = shaders;
	const [filter = 1, size = 1, rotation = 0] = values;
	const reduced = {
		width: Math.max(1, Math.trunc(width / 4)),
		height: Math.max(1, Math.trunc(height / 4)),
	};
	// Metal's fast power uses the magnitude of the signed contrast signal.
	const source = fragment({ bytes: sparkle }).replace(
		"pow(gray,",
		"pow(abs(gray),"
	);
	const uniforms = {
		kiraScale: 2 * size,
		u_RotateRadian: rotation * Math.PI,
		u_Freq: 1,
		u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
	};
	const passes: Stage[] = [
		{
			source: fragment({ bytes: capture }),
			inputs: { u_albedo: 0 },
			uniforms: {},
			...reduced,
		},
		{
			source: fragment({
				bytes: average,
				replace: { uniAlphaCurrent: "qClock.x" },
			}),
			inputs: { u_albedo: 0 },
			uniforms: { uniAlpha2: 0.5 },
			history: {
				buf1Texture: { cache: 0, age: 1 },
				buf2Texture: { cache: 0, age: 2 },
			},
			...reduced,
		},
		...[13, 29].map((kiraNum) => ({
			source,
			inputs: { avgTexture: 2, kiraTexture: -2 },
			uniforms: { ...uniforms, kiraNum },
		})),
		{
			source: fragment({ bytes: output, replace: { u_Intensity: "qClock.y" } }),
			inputs: {
				u_albedo: 0,
				kira1Texture: 3,
				kira2Texture: 4,
				filterTexture: -1,
			},
			uniforms: {},
			sourceAlpha: true,
		},
		sourceOverStage({ layer: 5 }),
	];
	const step = historyStep({ frameRate });
	const captureDepth = 2;
	const stride = 2;
	let elapsed = 0;
	return {
		passes,
		history: {
			frameRate,
			captures: [{ source: 1, depth: captureDepth, stride }],
		},
		clock: ({ seconds, duration }: { seconds: number; duration: number }) => {
			const action = step({ seconds, duration });
			if (action === 0) elapsed = 0;
			if (action === 2) elapsed++;
			// The first frame retains its material default. Both history slots must fill before blending.
			return [
				elapsed >= stride * captureDepth ? 0.5 : 1,
				elapsed === 0 ? 1 : filter,
			];
		},
	};
}

export function openGlitter(session: LayerSession & { kind: GlitterKind }) {
	const graph = glitterGraph({ ...session, shaders: materialStages(session) });
	return openGraphSession({
		...session,
		...graph,
		premultiply: { name: "*", rounding: "byte" },
	});
}
