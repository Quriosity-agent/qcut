import { seekSeconds } from "./effect-clock.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { landmarkRectangle } from "./face-rectangle.js";
import { luaRandom } from "./lua-random.js";
interface Screen {
	width: number;
	height: number;
}
const aspect = 471 / 543;
function paperJitter({ random }: { random: () => number }) {
	const centered = (radius: number) => (2 * random() - 1) * radius;
	const angle = random() * 360;
	const bgX = centered(0.005),
		bgY = centered(0.005);
	const bgAngle = centered(0.5),
		bgScale = 1.03 + random() * 0.02;
	const absent = [centered(0.12), centered(0.12)];
	const present = [centered(0.08), centered(0.08)];
	// The sequence consumes two unused foreground offsets before its angle and scale.
	random();
	random();
	const fgAngle = centered(4),
		fgScale = 1.05 + 0.35 * random();
	return {
		angle,
		bgX,
		bgY,
		bgAngle,
		bgScale,
		absent,
		present,
		fgAngle,
		fgScale,
	};
}

export function paperFaces({
	sample,
	width,
	height,
	step,
}: Screen & { sample: FacePropSample | null; step: number }) {
	if (!sample) return;
	const subjects = [
		sample,
		...(sample.peers ?? (sample.secondary ? [sample.secondary] : [])),
	];
	const group = step % 4 === 0;
	const faces = group ? subjects : [subjects[step % subjects.length]];
	const bounds = faces.map((face) =>
		landmarkRectangle({ sample: face, width, height, compact: true })
	);
	const left = Math.min(...bounds.map((v) => v.x));
	const bottom = Math.min(...bounds.map((v) => v.y));
	const right = Math.max(...bounds.map((v) => v.x + v.width));
	const top = Math.max(...bounds.map((v) => v.y + v.height));
	if (!(right > left && top > bottom)) return;
	return {
		x: (left + right) * 0.5,
		y: bottom + (top - bottom) * (group ? 0.5 : 0.6),
		w: right - left,
		h: top - bottom,
		multiple: faces.length > 1,
	};
}
export function paperMotion({
	width,
	height,
	speed,
}: Screen & { speed: number }) {
	const unit = 720 / Math.min(width, height);
	const w = width * unit,
		h = height * unit;
	let random = luaRandom();
	let jitter: ReturnType<typeof paperJitter>;
	let last = -1;
	let prev = -1;
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		const t = seekSeconds({ seconds });
		const step = Math.floor((t * (2 + 10 * speed)) / 0.8);
		const first = last === -1 || t < prev;
		if (t < prev) random = luaRandom();
		if (first || step !== last) jitter = paperJitter({ random });
		prev = t;
		last = step;
		const face = paperFaces({ sample, width, height, step });
		const scale = [6, 4, 3, 2][step % 4] * (face?.multiple ? 0.4 : 1);
		const [dx, dy] = face ? jitter.present : jitter.absent;
		const cw = face
			? Math.max(face.w * w, face.h * h * aspect)
			: 0.3 * Math.min(w, h * aspect);
		const span = Math.min(1080, Math.max(144, cw * scale));
		return {
			index: step % 8,
			first,
			background: [
				(0.5 + jitter.bgX) * w,
				(0.5 + jitter.bgY) * h,
				jitter.bgScale,
				jitter.bgAngle,
			],
			foreground: [
				(0.5 + dx) * w,
				(0.5 + dy) * h,
				jitter.fgScale,
				jitter.fgAngle,
			],
			paper: [
				((face?.x ?? 0.5) + dx) * w,
				((face?.y ?? 0.5) + dy) * h,
				span,
				jitter.angle,
				span / aspect,
			],
		};
	};
}
