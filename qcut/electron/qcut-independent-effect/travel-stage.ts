import { inverseLensCoefficients } from "./lens-polynomial.js";
import { TRIMMED_CAMERA_PERIOD, ease } from "./camera-path.js";
import { springCenter } from "./travel-spring.js";

export type StageKind = "turn-view" | "spring-view" | "shake-view";
const linear = [1 / 6, 1 / 6, 5 / 6, 5 / 6];
const smooth = [0.33333333, 0, 0.66666667, 1];
function progress({
	time,
	start,
	end,
	keys = linear,
}: {
	time: number;
	start: number;
	end: number;
	keys?: number[];
}) {
	if (time < start) return 0;
	if (time >= end) return 1;
	return ease({ keys, t: (time - start) / (end - start) });
}

function turn({ time }: { time: number }) {
	const first = progress({ time, start: 0, end: 0.76 });
	const middle = progress({ time, start: 0.76, end: 1.56 });
	const last = progress({ time, start: 1.56, end: 2 });
	const scale =
		1.2 *
		(2.82 -
			1.32 * first -
			0.2 * progress({ time, start: 0.76, end: 2 }) -
			0.3 * progress({ time, start: 2, end: 2.6 }));
	const x =
		(1800 +
			(739.430097528 - 1800) * first +
			(483.715818353 - 739.430097528) * middle +
			(640 - 483.715818353) * last) /
		1280;
	const y =
		(360 -
			168 * first +
			(526.571426392 - 192) * middle +
			(360 - 526.571426392) * last) /
		720;
	const f =
		time >= 1.84
			? 0
			: (77 - 74 * progress({ time, start: 0, end: 0.28 })) / 180;
	const [k1, k2] = inverseLensCoefficients({ turn: f });
	const gain =
		2 **
		((7 *
			(progress({ time, start: 0.76, end: 0.92 }) -
				progress({ time, start: 0.92, end: 1 }))) /
			2.2);
	const a = 180 * (1 - progress({ time, start: 1.68, end: 2.2 })),
		b = 180 * (1 - progress({ time, start: 1.64, end: 2.16 }));
	const poses = Array.from({ length: 6 }, (_, j) => {
		const angle = ((a + (b - a) * (0.75 + 0.1 * j)) * Math.PI) / 180;
		return { x: 0.5, y: 0.5, s: Math.sin(angle), c: Math.cos(angle) };
	});
	return { kind: "turn-view", scale, x, y, k1, k2, gain, poses } as const;
}
function spring({ time }: { time: number }) {
	const blur = [0.39, 0, 0.61, 1];
	const amount =
		300 *
		(progress({ time, start: 1, end: 1.166667, keys: blur }) -
			progress({ time, start: 1.166667, end: 1.3, keys: blur }));
	const peak =
		progress({ time, start: 1, end: 1.166667, keys: [1 / 6, 1 / 6, 0.66, 1] }) -
		progress({
			time,
			start: 1.166667,
			end: 1.3,
			keys: [0.34, 0, 5 / 6, 5 / 6],
		});
	const echo =
		progress({ time, start: 1.666667, end: 1.8 }) -
		progress({ time, start: 1.8, end: 1.933333 });
	const gain = 2 ** ((1.5 * peak + 3 * echo) / 2.2);
	const a = springCenter({ time: time - 1 / 30 }),
		b = springCenter({ time });
	const poses = Array.from({ length: 6 }, (_, j) => {
		const t = 0.75 + 0.2 * j;
		return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: 0, c: 1 };
	});
	return { kind: "spring-view", amount, gain, poses } as const;
}
export function cameraStage({
	kind,
	width,
	height,
	values,
	seconds,
}: {
	kind: StageKind;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	seconds: number;
}) {
	const clock = Math.round(seconds * 1e6) / 1e6;
	const scaled = clock * (0.5 + (values[0] ?? 1 / 3) * 1.5);
	if (kind === "turn-view") return turn({ time: scaled % 2.96 });
	const time = scaled % (kind === "spring-view" ? TRIMMED_CAMERA_PERIOD : 3);
	if (kind === "spring-view") return spring({ time });
	// The shaker follows the playback clock. Speed affects only the radial blur envelope.
	const z = 4 * Math.PI * clock,
		span = (96 * Math.min(width, height)) / 1080;
	const dx =
		(span *
			(0.5 * Math.cos(z) +
				0.32 * Math.sin(z * 1.5) +
				0.18 * Math.cos(z * 2.5))) /
		width;
	const dy =
		(-span *
			(0.5 * Math.sin(z) +
				0.32 * Math.cos(z * 1.5) +
				0.18 * Math.sin(z * 2.5))) /
		height;
	const beat = ({ start }: { start: number }) =>
		progress({ time, start, end: start + 0.5, keys: smooth });
	const amount =
		(0.42 * (beat({ start: 0.5 }) - beat({ start: 1 })) -
			0.265 * (beat({ start: 1.5 }) - beat({ start: 2 }))) *
		(4 * (values[1] ?? 0.75) - 2);
	return { kind: "shake-view", amount, dx, dy } as const;
}
export function stageFields({
	stage,
}: {
	stage: ReturnType<typeof cameraStage>;
}) {
	if (stage.kind === "shake-view") return [stage.amount, stage.dx, stage.dy];
	if (stage.kind === "spring-view")
		return [
			stage.amount,
			stage.gain,
			...stage.poses.flatMap(({ x, y }) => [x, y]),
		];
	return [
		stage.scale,
		stage.x,
		stage.y,
		stage.k1,
		stage.k2,
		stage.gain,
		...stage.poses.flatMap(({ s, c }) => [s, c]),
	];
}
export function springSamples({
	width,
	height,
	amount,
}: {
	width: number;
	height: number;
	amount: number;
}) {
	const ratio =
		amount <= 10 ? 0.8 : amount <= 50 ? 0.7 : amount <= 200 ? 0.5 : 0.25;
	const w = Math.max(1, Math.floor(width * ratio)),
		h = Math.max(1, Math.floor(height * ratio));
	let count =
		ratio * amount +
		(amount <= 10 ? 0 : amount <= 50 ? 2 : amount <= 200 ? 10 : 60);
	count *= amount <= 10 ? 1 : amount <= 50 ? 0.78 : amount <= 200 ? 0.66 : 0.7;
	if (count < 2) count = Math.round(count);
	const size = Math.max(Math.min(width, height), Math.max(width, height) / 2);
	const step = (amount * 0.001 * size) / height / Math.max(1e-5, count);
	const weights = Array.from({ length: Math.floor(count) + 1 }, (_, k) =>
		k ? Math.exp(-0.5 * ((k * step * 3000) / amount) ** 2) : 1
	);
	return { w, h, step, weights };
}
