import { layerGraph, type FrameTime } from "./layer-composition.js";
import {
	layerElapsed,
	openLayerSession,
	type LayerSession,
} from "./layer-session.js";
import { table, readAnimationLiteral } from "./animation-literal.js";
import { fragment, materialStages } from "./seek-graph.js";
import { pairedShaders } from "./layer-vertex.js";
import { sourceOverStage } from "./source-composite.js";
import {
	relativeKeys,
	sampledAxis,
	sampledPair,
} from "./seek-sampled-tracks.js";
import { SEEK_RIPPLE_PRESETS } from "./seek-ripple-presets.js";

export type RippleKind = (typeof SEEK_RIPPLE_PRESETS)[number]["kind"];
export function isRipple(kind: string): kind is RippleKind {
	return SEEK_RIPPLE_PRESETS.some((p) => p.kind === kind);
}
function ramp({ value }: { value: number }) {
	return Math.min(1, Math.max(0, value));
}
export function smearFrame({
	seconds,
	speed = 0.454545454545,
}: {
	seconds: number;
	speed?: number;
}) {
	const elapsed = layerElapsed({ seconds, speed: 0.5 + 1.1 * speed }) % 3;
	const frame = elapsed * 30 + 12 * ramp({ value: (elapsed - 4 / 30) / 0.6 });
	return { frame, mask: Math.floor(frame) % 35 };
}
export function smearClock({
	animation,
	lighting,
	values,
}: {
	animation?: Buffer | null;
	lighting: Buffer;
	values: LayerSession["values"];
}) {
	if (!animation) throw new Error("Missing distortion tracks.");
	const text = animation.toString("utf8");
	const transform = table(
		table(readAnimationLiteral({ text, name: "Transform" })).layer0
	);
	const effects = table(
		readAnimationLiteral({ text, name: "Effect", indexedLists: true })
	);
	const shine = table(
		readAnimationLiteral({ text: lighting.toString("utf8"), name: "ANIM" })
	);
	const position = sampledPair({ samples: transform.position });
	const scale = sampledPair({ samples: transform.scale });
	const color = relativeKeys({
		samples: effects["0/Universe_Distort_RGB_Separation-0001"],
	});
	const smear = relativeKeys({ samples: effects["0/ADBE Motion Blur-0002"] });
	const wave = relativeKeys({
		samples: effects["0/ADBE Displacement Map-0003"],
	});
	const [blur = 1, chroma = 1, speed, intensity = 1, light = 0.5] = values;
	// The lighting layer subtracts the one-based sample index when interpolating.
	const x = sampledAxis({ samples: shine.x, lag: 1 });
	const y = sampledAxis({ samples: shine.y, lag: 1 });
	const glow = sampledAxis({ samples: shine.l, lag: 1 });
	let previous: number | undefined;
	function sample({ seconds }: { seconds: number }) {
		const { frame, mask } = smearFrame({ seconds, speed });
		const now = { frame },
			last = { frame: frame - 0.9 };
		const elapsed =
			layerElapsed({ seconds, speed: 0.5 + 1.1 * (speed ?? 0.4545454545) }) % 3;
		// The normalized sample span keeps a near-integer phase on the correct side of a key.
		const f =
			(10 / 88 +
				(37 / 88 - 10 / 88) *
					ramp({ value: (elapsed - 4 / 30) / (34 / 30 - 4 / 30) })) *
			88;
		const at = { frame: f };
		const strength =
			(ramp({ value: (f - 8) / 9 }) * ramp({ value: (32 - f) / 15 })) ** 2;
		return {
			mask,
			pose: [
				...position(now),
				...scale(now),
				...position(last),
				...scale(last),
			],
			power: 0.5 * ramp({ value: (14 - frame) / 10 }),
			fringe: 2 * chroma * color(now),
			smear: smear(now) * blur,
			wave: wave(now) * 0.004 * intensity,
			center: [0.5 + (x(at) - 0.5) * 0.7, 0.5 + (0.5 - y(at)) * 0.7],
			light: 1 + glow(at) * 1.5 * light,
			spread: strength * 0.7,
		};
	}
	let cached: ReturnType<typeof sample>;
	return ({ seconds }: Pick<FrameTime, "seconds">) => {
		if (seconds !== previous) {
			cached = sample({ seconds });
			previous = seconds;
		}
		return cached;
	};
}

export function openRipple(session: LayerSession & { kind: RippleKind }) {
	const { width, height, values, data } = session;
	const stages = materialStages(session);
	const clock = smearClock({
		animation: data.animation,
		lighting: stages[13],
		values,
	});
	const graph = layerGraph({ width, height });
	const big = {
		width: Math.floor(width * (1000 / 950)),
		height: Math.floor(height * (1000 / 950)),
	};
	const unit = Math.min(width, height) / 1000;
	const screen = [width / unit, height / unit];
	const motion = pairedShaders({
		fragment: stages[0],
		vertex: stages[8],
		replace: {
			u_position0: "qPose[0].xy",
			u_scale0: "qPose[0].zw",
			u_position1: "qPose[1].xy",
			u_scale1: "qPose[1].zw",
			u_intensity: "qClock.x",
		},
	});
	let layer = graph.stage({
		...big,
		...motion,
		vertex: motion.vertex.replace(
			"uniform vec4 qClock",
			"uniform vec4 qPose[2];\nuniform vec4 qClock"
		),
		samples: [
			{ name: "qPose", count: 2, width: 4, sample: (f) => clock(f).pose },
		],
		inputs: { u_base: 0 },
		uniforms: { u_screen_size: screen, u_size: screen },
		clock: (f) => [clock(f).power],
	});
	layer = graph.stage({
		...big,
		...pairedShaders({
			fragment: stages[1],
			vertex: stages[9],
			replace: { u_radius: "qClock.x" },
		}),
		inputs: { u_base: layer },
		uniforms: { u_screen_size: screen, u_angle: Math.PI / 2 },
		clock: (f) => [clock(f).fringe],
	});
	const streak = fragment({
		bytes: stages[2],
		replace: { u_intensity: "qClock.x" },
	});
	const colorLayer = layer;
	const smearing = (f: FrameTime) => clock(f).smear !== 0;
	layer = graph.during({
		visible: smearing,
		render: () => {
			for (const [index, weight] of [
				2 / 7.3,
				1 / 7.3,
				0.06,
				0.5 / 7.3,
				0.25 / 7.3,
				0.03,
			].entries()) {
				const vertical = index % 3 !== 2;
				layer = graph.stage({
					...big,
					source: streak,
					inputs: { u_src: layer },
					uniforms: {
						u_step_x: vertical ? 0 : 1 / screen[0],
						u_step_y: vertical ? 1 / screen[1] : 0,
					},
					clock: (f) => [weight * clock(f).smear],
				});
			}
			return layer;
		},
	});
	const displace = fragment({
		bytes: stages[3],
		replace: { u_offset: "qClock.xy" },
	})
		.replace("uniform sampler2D u_base;", "uniform sampler2D u_base, still;")
		.replace(
			"texture2D(tex, fract(uv))",
			"(qClock.z>0.?texture2D(tex,fract(uv)):texture2D(still,fract(uv)))"
		);
	layer = graph.stage({
		...big,
		source: displace,
		inputs: { u_base: layer, u_mask: -1, still: colorLayer },
		uniforms: {},
		clock: (f) => [clock(f).wave, 0, Number(smearing(f))],
	});
	layer = graph.stage({
		...pairedShaders({ fragment: stages[4], vertex: stages[10] }),
		inputs: { u_src: layer },
		uniforms: { u_ratio: 1000 / 950 },
	});
	layer = graph.stage({
		...pairedShaders({
			fragment: stages[5],
			vertex: stages[11],
			replace: { u_position: "qClock.xy" },
		}),
		inputs: { u_src: layer },
		uniforms: { u_screen_size: [width, height], u_scale: 1, u_angle: 0 },
		clock: (f) => clock(f).center,
	});
	layer = graph.stage({
		source: fragment({
			bytes: stages[6],
			replace: { u_intensity: "qClock.x" },
		}),
		inputs: { u_src: layer },
		uniforms: {},
		clock: (f) => [clock(f).light],
	});
	const halo = pairedShaders({
		fragment: stages[7],
		vertex: stages[12],
		replace: { u_intensity: "qClock.x" },
	});
	const scale = Math.min(width, height) / 720;
	const bright = layer;
	const streaking = (f: FrameTime) => clock(f).spread > 0;
	layer = graph.during({
		visible: streaking,
		render: () => {
			for (const [i, w] of [20, 10, 5, 2.5, 1, 0.5].entries()) {
				layer = graph.stage({
					...halo,
					inputs: { u_src: layer },
					uniforms: {
						u_step_x: scale / width,
						u_step_y: scale / height,
						u_direction: i < 4 ? 0.5 : 0,
					},
					clock: (f) => [clock(f).spread * w],
				});
			}
			return layer;
		},
	});
	graph.stage({
		...sourceOverStage({ layer, idleLayer: bright }),
		clock: (f) => [Number(streaking(f))],
	});
	return openLayerSession({
		...session,
		graph,
		images: (f) => [clock(f).mask],
	});
}
