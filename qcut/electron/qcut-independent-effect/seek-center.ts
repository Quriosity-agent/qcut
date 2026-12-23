import { readCurveSet } from "./animation-curves.js";
import type { LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment, materialStages, openGraphSession } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

const scaleInputs = Object.fromEntries(
	Array.from({ length: 8 }, (_, i) => [
		`u_scale${i + 1}`,
		`${i < 4 ? "qClock" : "qExtra"}.${"xyzw"[i % 4]}`,
	])
);
function centerTime({ seconds, speed }: { seconds: number; speed: number }) {
	const stamp = Math.round(seconds * 1e6) / 1e6;
	const local = (stamp * speed + 0.001) % (109 / 30);
	return { stamp, local, frame: Math.floor(local * 30) };
}

export function centerTimeline({
	text,
	values,
}: {
	text: string;
	values: LayerSession["values"];
}) {
	const [rate = 1 / 3, filter = 0, noise = 0] = values;
	const speed = 0.5 + 1.5 * rate;
	const curves = readCurveSet({
		text,
		name: "AE",
		iterations: 17,
		tracks: Array.from({ length: 8 }, (_, i) => `ADBE Scale_0${i + 1}`),
	});
	return {
		indices: ({ seconds }: { seconds: number }) => [
			centerTime({ seconds, speed }).frame % 28,
		],
		clock: ({ seconds, duration }: { seconds: number; duration: number }) => {
			const { stamp, local, frame } = centerTime({ seconds, speed });
			// The native shutter starts its end fade no earlier than 2.7 s.
			const amount = Math.max(
				0,
				Math.min(1, (Math.max(3, duration) - stamp) / 0.3)
			);
			const scales = curves.map((curve) => curve({ seconds: local })[0] * 0.01);
			scales[7] = 1 + (scales[7] - 1) * amount;
			const flash = frame >= 50 && frame <= 62 && frame % 2 === 0;
			return [
				...scales,
				Number(flash),
				Number(frame < 63),
				noise * amount,
				filter * amount,
			];
		},
	};
}

export function openCenter(session: LayerSession) {
	const { data, values } = session;
	if (!data.animation) throw new Error("Missing center flash animation.");
	const [filter, layers, matte, vertex] = materialStages(session);
	function stack({ mask }: { mask: boolean }) {
		const opacity = mask ? "0." : "qDetail.z";
		return {
			...pairedShaders({
				fragment: layers,
				vertex,
				replace: {
					...scaleInputs,
					u_alpha: mask ? "0." : "qDetail.x",
					u_alpha0: "qDetail.y",
					u_opacity1: opacity,
					u_opacity2: opacity,
				},
			}),
			inputs: { u_src1: -3, u_src2: -2, u_base: mask ? 0 : 1 },
			uniforms: {
				u_scale0: 1,
				u_dst_aspect: 9 / 16,
				u_src_aspect: 1,
				u_min_y: 0.6,
				u_max_y: 0.88,
			},
			width: 720,
			height: 1280,
		};
	}
	return openGraphSession({
		...session,
		clockVectors: 3,
		premultiply: { name: "b0.png", rounding: "byte" },
		...centerTimeline({ text: data.animation.toString("utf8"), values }),
		passes: [
			{
				source: fragment({
					bytes: filter,
					replace: { u_opacity: "qDetail.w" },
				}),
				inputs: { u_lut: -1, u_base: 0 },
				uniforms: {},
			},
			stack({ mask: false }),
			stack({ mask: true }),
			{
				source: fragment({ bytes: matte }),
				inputs: { u_base: 2, u_mask: 3 },
				uniforms: {},
			},
			sourceOverStage({ layer: 4 }),
		],
	});
}
