import { hostTimestamp } from "./effect-clock.js";
import type { BodyPose } from "./effect-pose.js";
import type { LayerGraph } from "./layer-composition.js";
import { BODY_NEON } from "./body-neon-presets.js";
import { trailPair } from "./body-trail-mesh.js";
import { trailAnchor } from "./body-trail-motion.js";
import { fragment } from "./seek-graph.js";

const [profile] = BODY_NEON;
export function neonMotion({
	aspect,
	lifetime,
}: {
	aspect: number;
	lifetime: number;
}) {
	function create() {
		return [4, 7, 10, 13].map((id) => ({
			id,
			anchor: trailAnchor({
				x: 0,
				y: 0,
				trackEverySample: true,
				aspect,
				lifetime,
				minimumStep: 0.001,
			}),
		}));
	}
	let joints = create();
	let last = -1;
	let previous = 0;
	let strips: number[][] = [];
	return ({
		time,
		seconds,
		pose,
	}: {
		time: number;
		seconds: number;
		pose: BodyPose | null;
	}) => {
		if (time === last && time !== 0) return strips;
		if (time === 0) joints = create();
		const now = hostTimestamp({ seconds });
		const delta = time ? now - previous : 0;
		last = time;
		previous = now;
		strips = joints.map(({ id, anchor }) => {
			anchor.update({ delta, slot: anchor.slot, point: pose?.points[id] });
			return anchor.strip();
		});
		return strips;
	};
}

export function neonGraph({
	graph,
	width,
	height,
	shaders,
	readPose,
	values,
	blur,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	readPose?: () => BodyPose | null;
	values: readonly (number | undefined)[];
	blur: ({
		input,
		radius,
		output,
	}: {
		input: number;
		radius: number;
		output?: { width: number; height: number };
	}) => number;
}) {
	const size = values[0] ?? profile.defaultValue;
	const hue = values[1] ?? profile.secondaryDefault;
	const range = values[2] ?? profile.extraControls[0].defaultValue;
	const motion = neonMotion({
		aspect: width / height,
		lifetime: 0.1 + 1.9 * size,
	});
	const brush = {
		width: Math.max(1, Math.floor(width * 0.3)),
		height: Math.max(1, Math.floor(height * 0.3)),
	};
	// Position is normalized against the input, but the projection uses the rounded brush target.
	const common = {
		graph,
		size: brush,
		aspect: brush.width / brush.height,
		bytes: shaders[0],
	};
	const u_lineWidth = 20 - 10 * size;
	let strips: number[][] = [];
	const hands = trailPair({
		...common,
		uniforms: {
			u_ColorTrail: [1, 0.117647097, 0.117647097, 1],
			u_ColorHead: [0.996078372, 0.117647097, 0.117647097, 1],
			u_lineWidth,
			u_saturation: hue,
			u_Intensity: range > 0.6666666 ? 0 : 2.5,
		},
		read: ({ time, seconds }) => {
			strips = motion({ time, seconds, pose: readPose?.() ?? null });
			return { right: strips[0], left: strips[1] };
		},
	});
	const feet = trailPair({
		...common,
		base: hands,
		uniforms: {
			u_ColorTrail: [0, 0, 1, 1],
			u_ColorHead: [0, 0, 1, 1],
			u_lineWidth,
			u_saturation: hue + 2 / 3,
			u_Intensity: range < 0.3333333 ? 0 : 2.5,
		},
		read: () => ({ right: strips[2], left: strips[3] }),
	});
	// Only the white core persists. The colored halo follows this frame's brush.
	const soft = blur({ input: feet, radius: 0.25, output: brush });
	const core = graph.stage({
		source: fragment({ bytes: shaders[1] }).replace(
			/texture2D\(u_albedo,\s*uv0\)/,
			"(qClock.x>0.?texture(u_albedo,uv0):vec4(0.))"
		),
		inputs: { u_Input: soft },
		history: { u_albedo: { cache: 0, age: 1 } },
		uniforms: { u_MixValue: 0.3 },
		clock: ({ time }) => [Number(time > 0)],
	});
	const inner = blur({ input: soft, radius: 1 });
	const outer = blur({ input: inner, radius: 1.5 });
	const glow = graph.stage({
		source: fragment({ bytes: shaders[3] }),
		inputs: { u_albedo: core, u_Blur: inner, u_Blur1: outer },
		uniforms: {
			u_OriginIntensity: 1,
			u_RainbowPow: 1.3,
			u_InnerIntensity: 2.8,
			u_BlurPow: 1,
			u_OuterIntensity: 2.8,
			u_BlurPow1: 1,
		},
	});
	graph.stage({
		source: fragment({ bytes: shaders[4] }),
		inputs: { mainTexture: 0, inputTex1: glow },
		uniforms: {},
	});
	return core;
}
