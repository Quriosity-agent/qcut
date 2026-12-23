import { sourceComposite, sourceOverStage } from "./source-composite.js";
import { holdExposure } from "./exposure-cache.js";
import { numbers, readAnimationLiteral } from "./animation-literal.js";
import { fragment, materialStages, openGraphSession } from "./seek-graph.js";
import type { LayerSession } from "./layer-session.js";
import { SEEK_EXPOSURE_PRESETS } from "./seek-exposure-presets.js";

export type ExposureKind = (typeof SEEK_EXPOSURE_PRESETS)[number]["kind"];
export function isExposure(kind: string): kind is ExposureKind {
	return SEEK_EXPOSURE_PRESETS.some((p) => p.kind === kind);
}
export function comicLayout({ aspect }: { aspect: number }) {
	if (aspect > 17 / 9) return 6;
	if (aspect > 14 / 9) return 1;
	if (aspect > 7 / 6) return 5;
	if (aspect > 6 / 7) return 0;
	if (aspect > 9 / 14) return 2;
	if (aspect > 9 / 17) return 3;
	if (aspect > 9 / 20) return 4;
	return 0;
}
function comic(session: LayerSession) {
	const { data, profile, width, height } = session;
	const first = 2 * comicLayout({ aspect: width / height });
	const [main, alpha] = materialStages(session);
	const wide = width > height;
	return openGraphSession({
		...session,
		profile: { ...profile, textures: profile.textures.slice(first, first + 2) },
		data: { ...data, textures: data.textures.slice(first, first + 2) },
		premultiply: { name: "*", rounding: "byte" },
		passes: [
			{
				source: fragment({ bytes: main }),
				inputs: {
					inputImageTexture: 0,
					_MainTex: -1,
					...Object.fromEntries(
						Array.from({ length: 7 }, (_, i) => ["inputMaskTexture" + i, -2])
					),
				},
				uniforms: {
					maskIndex: 0,
					center: [0.5, 0.5],
					trans_params1: wide ? [1, 0.78, 0.5] : [1, 0.5, 0.22],
					trans_params2: wide ? [1.2, 0.25, 0.15] : [1.2, 0.27, 0.69],
					trans_params3: wide ? [1.3, 0.22, 0.73] : [1.3, 0.85, 0.75],
				},
			},
			{
				sourceAlpha: true,
				source: fragment({ bytes: alpha }),
				inputs: { u_InputTex: 0, u_OutputTex: 1 },
				uniforms: {},
			},
			sourceOverStage({ layer: 2 }),
		],
		clock: () => [],
	});
}

export function burstSchedule({
	animation,
	frames,
	speed,
	portrait,
}: {
	animation?: Buffer | null;
	frames: number;
	speed?: number;
	portrait: boolean;
}) {
	if (!animation) throw new Error("Missing burst timing.");
	const text = animation.toString("utf8").replace(/^seqConfig\./gm, "local ");
	const read = ({ name }: { name: string }) =>
		numbers(readAnimationLiteral({ name, text }));
	const ticks = read({ name: "FrameList" }),
		x = read({ name: "FrameOffsetX" }),
		y = read({ name: "FrameOffsetY" });
	if (
		!frames ||
		ticks[0] !== 0 ||
		[ticks, x, y].some((v) => v.length !== frames) ||
		ticks.some(
			(n, j) => !Number.isSafeInteger(n) || (j > 0 && n <= ticks[j - 1])
		)
	)
		throw new Error("Invalid burst animation.");
	const duration = ticks[frames - 1] + 5;
	const rate = speed === undefined ? 1 : 0.5 + 0.9 * speed;
	let last = 0,
		current = 0;
	return ({ seconds }: { seconds: number }) => {
		const time = Math.round(seconds * 1e6) / 1e6;
		// At exact shutter cuts, native incremental time can be one ULP below a key.
		if (time < last) {
			last = 0;
			current = 0;
		}
		current = (current + (time - last) * 30 * rate) % duration;
		last = time;
		const next = ticks.findIndex((v) => v > current);
		const index = (next < 0 ? frames : next) - 1;
		const offset = portrait ? [-y[index], x[index]] : [x[index], y[index]];
		return { index, offset, noise: Math.floor(Math.fround(time) * 16) % 4 };
	};
}

export async function openExposure({
	kind,
	...session
}: LayerSession & { kind: ExposureKind }) {
	if (kind === "comic-triptych") return comic(session);
	const {
		frameRate,
		width,
		height,
		values: [speed, intensity = 0, noise],
		data,
		profile,
	} = session;
	const [filter, dust, border] = materialStages(session);
	const portrait = height > width;
	const u_Flag = Number(portrait);
	const schedule = burstSchedule({
		animation: data.animation,
		frames: profile.streams?.[0].strips[0].frames ?? 0,
		speed,
		portrait,
	});
	const grain = noise === undefined ? 8 : Math.floor(noise * 50);
	const renderer = await openGraphSession({
		...session,
		passes: [
			{
				source: fragment({ bytes: filter }),
				inputs: { inputImageTexture: 0, inputImageTexture2: -1 },
				uniforms: { intensity },
			},
			{
				source: fragment({ bytes: dust }),
				inputs: { inputImageTexture: 1, _MainTex: -3 },
				uniforms: { u_Flag, lightNoise: grain, darkNoise: grain },
			},
			{
				source: fragment({
					bytes: border,
					replace: { u_AllOffsetX: "qClock.x", u_AllOffsetY: "qClock.y" },
				}),
				inputs: { u_Albedo: 2, _MainTex: -2 },
				uniforms: {
					u_Flag,
					u_YOffset: -21.6,
					u_YOffset1: -655.2,
					u_YOffset2: 624.96,
					u_Scale: 1,
					u_Strength: 1,
					u_ScreenParams: [width, height, 1 / width, 1 / height],
				},
			},
		],
		indices: (frame) => {
			const v = schedule(frame);
			return [v.index, v.noise];
		},
		clock: (frame) => schedule(frame).offset,
	});
	return sourceComposite({
		coverage: "source-alpha",
		session: holdExposure({
			session: renderer,
			signal: session.signal,
			frameRate,
			captureKey: (frame) => schedule(frame).index,
		}),
	});
}
