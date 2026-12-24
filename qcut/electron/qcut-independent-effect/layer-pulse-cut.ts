import { fragment, type Stage } from "./seek-graph.js";
import { readCurveSet } from "./animation-curves.js";
import {
	table,
	list,
	readAnimationLiteral,
	type AnimationTable,
} from "./animation-literal.js";
import { sourceOverStage } from "./source-composite.js";
import type { PulseSeekMaterial } from "./layer-pulse-seek.js";
function sequence({ layer, name }: { layer: AnimationTable; name: string }) {
	const track = list(layer[name]).map((value) => {
		const { x, y } = table(value);
		if (typeof x !== "number" || typeof y !== "number")
			throw new Error("Invalid motion sample.");
		return [x, y];
	});
	if (!track.length) throw new Error("Missing motion samples.");
	return ({ frame }: { frame: number }) => {
		const j = Math.min(track.length - 1, Math.max(0, frame)),
			a = Math.floor(j),
			b = Math.ceil(j);
		return track[a].map((v, index) => v + (track[b][index] - v) * (j - a));
	};
}
// The authored decimal stays on the previous side of the cut at 6 and 21 seconds.
export function cutawayTime({
	seconds,
	speed = 0.333333333,
}: {
	seconds: number;
	speed?: number;
}) {
	return ((Math.round(seconds * 1e6) / 1e6) * (0.5 + speed)) % 3.5;
}
export function cutaway({
	shaders: [looks, brightness, x, move, blend, invert, y],
	values,
	width,
	height,
	animation,
}: PulseSeekMaterial) {
	if (!animation) throw new Error("Missing cutaway animation.");
	const text = animation.toString();
	const [animate = 1, speed, blur = 0.5, chroma = 0.2] = values;
	const motion = ({ name }: { name: string }) =>
		table(table(readAnimationLiteral({ text, name })).layer0);
	const layer = motion({ name: "AE_Motion1" });
	const base = sequence({ layer, name: "position" });
	const scale = sequence({ layer, name: "scale" });
	const card = sequence({
		layer: motion({ name: "AE_Motion2" }),
		name: "position",
	});
	const [first] = readCurveSet({
		name: "AE_Opacity1",
		tracks: ["ADBE Opacity_16"],
		text,
		iterations: 17,
	});
	const [exposure, second] = readCurveSet({
		name: "AE_Opacity2",
		tracks: ["ADBE Brightness & Contrast 2-0001_2", "ADBE Opacity_23"],
		text,
		iterations: 17,
	});
	const [third] = readCurveSet({
		name: "AE_Opacity3",
		tracks: ["ADBE Opacity_12"],
		text,
		iterations: 17,
	});
	const screen = [width, height].map(
		(s) => (s * 1080) / Math.min(width, height)
	);
	const passes: Stage[] = [];
	for (const [bytes, u_Angle] of [
		[x, 0],
		[y, 90],
	] as const)
		passes.push({
			source: fragment({ bytes }).replace(
				/uniform\s+int\s+GLOWSAMPLE\s*;/,
				"\n#define GLOWSAMPLE int(qDetail.z)\n"
			),
			inputs: { u_InputTex: passes.length },
			uniforms: {
				u_Angle,
				u_Steps: 1,
				u_ScreenParams: [width, height, 1 / width, 1 / height],
			},
		});
	const shift = (rgb: number[]) =>
		fragment({
			bytes: looks,
			replace: { u_params: "vec4(" + rgb.join(",") + ",qDetail.y)" },
		});
	// The 1290 × 726 asset is graded in the landscape composition before it is rotated.
	const picture = { width: 1920, height: 1080 };
	passes.push(
		{
			source: shift([0.0538, 0.0973, 0.0215]),
			inputs: { u_tex: 2 },
			uniforms: {},
		},
		{
			source: fragment({
				bytes: invert,
				replace: { u_opacity1: "qClock.w" },
			}).replace(
				"#define v_uv1 vUv",
				"\n#define v_uv1 ((vUv-.5-qClock.xy)/qClock.z+.5)\n"
			),
			inputs: { u_base: 3 },
			uniforms: {},
		},
		{
			...picture,
			source: fragment({
				bytes: brightness,
				replace: { u_brightness: "qExtra.z" },
			}),
			inputs: { u_base: -1 },
			uniforms: {},
		},
		{
			...picture,
			source: shift([0.0249, 0.0413, 0.0286]),
			inputs: { u_tex: 5 },
			uniforms: {},
		},
		{
			// Motion2 flips the output Y axis after rotating its landscape card.
			source: fragment({ bytes: move }).replace(
				"#define v_uv1 vUv",
				"uniform vec2 display;\nvec2 mapped(){vec2 p=(vUv-.5)*display-qExtra.xy;return vec2(-p.y,-p.x)/(vec2(1920.,1080.)*5.66)+.5;}\n#define v_uv1 mapped()\n"
			),
			inputs: { u_base: 6 },
			uniforms: { display: screen },
		},
		{
			source: fragment({
				bytes: blend,
				replace: { u_opacity2: "qExtra.w", u_opacity3: "qDetail.x" },
			}),
			inputs: { u_base: 4, u_src2: 7, u_src3: -2 },
			uniforms: {},
		},
		sourceOverStage({ layer: 8 })
	);
	const clock = ({ seconds }: { seconds: number }) => {
		const t = cutawayTime({ seconds, speed });
		if (t >= 1.5) return [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0];
		const motionTime = { frame: t * 30 },
			key = { seconds: t };
		const [x1, y1] = base(motionTime),
			[x2, y2] = card(motionTime);
		return [
			(x1 - 540) / screen[0],
			(960 - y1) / screen[1],
			scale(motionTime)[0] / 100,
			(animate * first(key)[0]) / 100,
			x2 - 540,
			960 - y2,
			1 + (animate * exposure(key)[0]) / 100,
			second(key)[0] / 100,
			third(key)[0] / 100,
			animate * chroma,
			Math.floor(15 * animate * blur),
			0,
		];
	};
	return { passes, clock, clockVectors: 3 as const };
}
