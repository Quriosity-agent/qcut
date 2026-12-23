import { readCurveSet } from "./animation-curves.js";
import { layerShader } from "./layer-composition.js";
import type { LayerSession } from "./layer-session.js";
import { historyStep, openGraphSession } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import { SEEK_RETIME_PRESETS } from "./seek-retime-presets.js";

const slots = 17;
const fps = 60;
const cycle = 84;

export type RetimeKind = (typeof SEEK_RETIME_PRESETS)[number]["kind"];
export function isRetime(kind: string): kind is RetimeKind {
	return SEEK_RETIME_PRESETS.some((profile) => profile.kind === kind);
}

export function captureSize({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const scale = Math.min(1, 1080 / Math.max(width, height));
	return {
		width: Math.max(1, Math.trunc(width * scale)),
		height: Math.max(1, Math.trunc(height * scale)),
	};
}

export function retimeSlots({ frameRate }: { frameRate: number }) {
	const step = historyStep({ frameRate });
	const captured = new Map<number, number>();
	let lap = -1;
	return ({
		seconds,
		duration,
		requested,
	}: {
		seconds: number;
		duration: number;
		requested: number;
	}) => {
		const absolute = (Math.round(seconds * 1e6) / 1e6) * fps + 0.01;
		const round = Math.floor(absolute / cycle);
		const frame = absolute % cycle;
		if (!step({ seconds, duration }) || round !== lap) {
			captured.clear();
			lap = round;
		}
		const index = Math.floor(frame) + 1;
		const old = captured.get(index);
		const write =
			index <= slots &&
			(old === undefined || Math.abs(frame - index) <= Math.abs(old - index))
				? index
				: 0;
		if (write) captured.set(write, frame);
		if (captured.has(requested)) return { write, read: requested };
		// Limit the search to two neighbors. A tie belongs to the later capture.
		for (const offset of [1, 2]) {
			const before = captured.get(requested - offset);
			const after = captured.get(requested + offset);
			if (before === undefined && after === undefined) continue;
			const earlier =
				before !== undefined &&
				(after === undefined ||
					Math.abs(before - frame) < Math.abs(after - frame));
			return { write, read: requested + (earlier ? -offset : offset) };
		}
		return { write, read: 0 };
	};
}

const grab = layerShader({
	body: `uniform sampler2D original;
void main(){pixel=texture(original,vUv);}`,
});
const move = layerShader({
	body: `uniform sampler2D captured;
uniform vec2 size;
void main(){
 vec2 v=(vUv-.5)*size;
 float s=sin(qClock.y),c=cos(qClock.y);
 vec2 uv=mat2(c,s,-s,c)*v/size/qClock.x+.5;
 pixel=texture(captured,uv);
}`,
});

export function openRetime(session: LayerSession & { kind: RetimeKind }) {
	const { data, width, height, frameRate } = session;
	if (!data.animation) throw new Error("Missing retiming data.");
	const [time, scale, rotation] = readCurveSet({
		text: data.animation.toString("utf8"),
		name: "AE",
		tracks: ["Time_1", "Scale_1", "Rotate_1"],
	});
	const select = retimeSlots({ frameRate });
	return openGraphSession({
		...session,
		history: {
			frameRate,
			captures: [{ source: 1, depth: slots, stride: 1, indexed: true }],
		},
		passes: [
			{
				source: grab,
				inputs: { original: 0 },
				uniforms: {},
				...captureSize({ width, height }),
			},
			{
				source: move,
				inputs: {},
				history: { captured: { cache: 0, age: 1 } },
				uniforms: { size: [width, height] },
			},
			sourceOverStage({ layer: 2 }),
		],
		clock: ({ seconds, duration }) => {
			const local = {
				seconds: (Math.round(seconds * 1e6) / 1e6) % (cycle / fps),
			};
			const requested = Math.round(time(local)[0] * fps);
			const { write, read } = select({ seconds, duration, requested });
			if (!read) return [1, 0, write, 0];
			return [
				scale(local)[0] / 50,
				(rotation(local)[0] * Math.PI) / 180,
				write,
				read,
			];
		},
	});
}
