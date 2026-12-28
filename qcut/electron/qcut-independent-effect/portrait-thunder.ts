import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { primedClipFrame } from "./clip-clock.js";
import { readAnimationLiteral, table } from "./animation-literal.js";
import { layerChannels } from "./layer-animation.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { lightingLut } from "./lighting-glow.js";
import { lightingCascade } from "./lighting-cascade.js";
import { inverseLensCoefficients } from "./lens-polynomial.js";
import { silhouetteBounds } from "./portrait-bounds.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

type Stamp = Pick<FrameTime, "seconds" | "duration">;

export function thunderClock({ speed }: { speed: number }) {
	const duration = 4 / (1 + speed);
	return ({ seconds, duration: total }: Stamp) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid thunder time.");
		// Lua takes the remainder at double precision. The decoder below
		// quantizes its boundary separately, so the last pose can coincide with clip zero.
		const local = (Math.round(seconds * 1e6) / 1e6) % (duration + 0.5);
		const progress = local / duration;
		const elapsed = progress * 3;
		const fade = Math.max(
			0,
			Math.min(1, (seconds - Math.max(total, 3) + 0.3) / 0.3)
		);
		return {
			elapsed,
			fade,
			time: Math.min(1, progress) * 75,
			gate: Math.min(
				1,
				elapsed > 1.5 ? (elapsed - 1.5) / 1.5 : (1.5 - elapsed) * 2
			),
		};
	};
}

function channels({ script, subject }: { script: Buffer; subject: boolean }) {
	const keys = layerChannels({
		tracks: table(
			readAnimationLiteral({
				text: script.toString("utf8"),
				name: subject ? "ae_attribute" : "ae_attribute1",
			})
		),
		subdivisions: 14,
		endpointsOnly: true,
	});
	return {
		move: keys({ name: "ADBE_Position_4_3" }),
		filter: keys({ name: "ADBE_IE_7d76720178e5762811d744c_0001_1_0" }),
		lens: keys({ name: "ADBE_IE_00641d3c00fde9dcc8ac8d3_0001_2_1" }),
	};
}
export function thunderFrames({
	speed,
	frameRate,
}: {
	speed: number;
	frameRate: number;
}) {
	const cycle = 4 / (1 + speed);
	const periodMicros = Math.round((cycle + 0.5) * 1e6);
	function position({ time }: { time: number }) {
		const microseconds = Math.round(time * 1e6);
		const lap = Math.floor(microseconds / periodMicros);
		const local = (microseconds - lap * periodMicros) / 1e6;
		const offset = Math.min(
			110,
			Math.floor(Math.fround((local / cycle) * 3) * 50)
		);
		return { lap, offset };
	}
	return ({
		seconds,
		elapsed,
		subject,
	}: {
		seconds: number;
		elapsed: number;
		subject: boolean;
	}) => {
		const dotsTime =
			subject && elapsed > 0.9 ? 0.9 + (elapsed - 0.9) * 0.6 : elapsed;
		const index = (t: number) => Math.min(44, Math.floor(((t * 25) / 30) * 25));
		const clip = primedClipFrame({
			frameRate,
			period: periodMicros / 1e6,
			seconds,
			position,
		});
		return {
			clips: [Math.min(109, clip)],
			streams: [index(dotsTime), index(elapsed)],
		};
	};
}
export function portraitThunderGraph({
	width,
	height,
	script,
	shaders,
	values,
	readMask,
	frameRate,
}: {
	frameRate: number;
	width: number;
	height: number;
	script: Buffer;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	readMask: () => SkinMaskFrame;
}) {
	if (shaders.length !== 11) throw new Error("Incomplete thunder material.");
	const [
		swell,
		dots,
		halo,
		threshold,
		blur,
		resolve,
		blend,
		transform,
		lens,
		grade,
		footage,
	] = shaders;
	const [
		background = 1,
		speed = 1 / 3,
		color = 1,
		distortion = 1,
		intensity = 0.7,
		luminance = 1,
	] = values;
	const graph = layerGraph({ width, height });
	const screen = screenParams({ width, height });
	const at = thunderClock({ speed });
	const frames = thunderFrames({ speed, frameRate });
	const regular = channels({ script, subject: false });
	const masked = channels({ script, subject: true });
	let keys = regular;
	let state = at({ seconds: 0, duration: 3 });
	let subject = false;
	// The authored matte progress is retained while the scene has no foreground.
	let gate = 0.979058027267456;
	let shift = 0;
	const frame = graph.stage({
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
		source: fragment({ bytes: swell }).replace(
			"#define uv0 vUv",
			"#define uv0 vec2(vUv.x,1.-vUv.y)"
		),
		inputs: { u_SourceTexture: -1 },
		uniforms: { intensity: 3, u_ScreenParams: screen },
		clock: (f) => {
			state = at(f);
			const bounds = silhouetteBounds(readMask());
			subject =
				!!bounds && bounds.width !== bounds.x && bounds.height !== bounds.y;
			keys = subject ? masked : regular;
			if (subject) gate = state.gate;
			if (!state.fade)
				shift = ((keys.move(state) - 960) * 1.5 * intensity) / 1920;
			return [];
		},
	});
	const common = {
		u_convertAlpha: 0,
		u_scale: [1, 1],
		u_ScreenParams: screen,
		u_cropType: 1,
		u_edgeType: 2,
		u_opacity: 1,
		u_color: color,
	};
	const top = (bytes: Buffer, replace: Record<string, string>) =>
		fragment({ bytes, replace }).replace(
			"#define uv0 vUv",
			"#define uv0 vec2(vUv.x,1.-vUv.y)"
		);
	const points = graph.stage({
		source: top(dots, { haveMatting: "qClock.x", progress: "qClock.y" }),
		inputs: {
			u_inputTexture: 0,
			u_seqTexture: -3,
			u_mattingTexture1: -1,
			u_mattingTexture: frame,
		},
		uniforms: {
			...common,
			u_seqTexSize: [200, 200],
			u_windowBlindwidth1: 250 / 3,
			u_windowBlindRotate1: 0,
		},
		clock: () => [Number(subject), gate],
	});
	const rings = graph.stage({
		source: top(halo, { haveMatting: "qClock.x" }),
		inputs: { _mainTex: -4, u_mattingTexture: -1 },
		uniforms: { ...common, u_seqTexSize: [720, 720] },
		clock: () => [Number(subject)],
	});
	const glow = lightingCascade({
		width,
		height,
		graph,
		layer: rings,
		threshold,
		blur,
		resolve,
		intensity: 0.8 * luminance,
	});
	const combined = graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { u_BaseTexure: points, u_SourceTexture: glow },
		uniforms: { u_NeedBlend: 1, u_layerType: 0, u_BlendMode: 1 },
	});
	const moved = graph.stage({
		source: fragment({ bytes: transform }).replace(
			"#define uv0 vUv",
			"#define uv0 (vUv+vec2(-qClock.x,qClock.x))"
		),
		inputs: { inputTex: combined },
		uniforms: { alpha: 1, mirrorEdge: 1 },
		clock: () => [shift * (1 - state.fade)],
	});
	const optical = graph.stage({
		source: fragment({
			bytes: lens,
			replace: { u_distortParam1: "qClock.x", u_distortParam2: "qClock.y" },
		}),
		inputs: { u_inputTexture: moved },
		uniforms: {
			u_center: [0.5, 0.5],
			u_fovXScale: 1,
			u_fovYScale: height / width,
			u_inverseLensDistortion: 1,
		},
		clock: () =>
			inverseLensCoefficients({
				turn: (keys.lens(state) * distortion * (1 - state.fade)) / 180,
			}),
	});
	const colors = lightingLut({
		graph,
		layer: optical,
		bytes: grade,
		intensity: () => keys.filter(state) / 100,
	});
	graph.stage({
		source: top(footage, { m_alpha: "qClock.x" }),
		inputs: { u_seqTexture: -5, u_inputTexture: colors, OriInputTex: 0 },
		uniforms: { ...common, u_seqTexSize: [720, 720], u_opacity: background },
		clock: () => [state.fade],
	});
	return {
		...graph,
		indices: ({ seconds, duration }: Stamp) =>
			frames({ seconds, elapsed: at({ seconds, duration }).elapsed, subject }),
	};
}
