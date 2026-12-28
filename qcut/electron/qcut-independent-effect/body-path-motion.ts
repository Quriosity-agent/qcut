import type { BodyPose } from "./effect-pose.js";
import { luaRandom } from "./lua-random.js";

interface Joint {
	index: number;
	startX: number;
	startY: number;
	dx: number;
	dy: number;
	line: boolean;
	curve: boolean;
}

interface PathFrame {
	curves: number[];
	lines: number[];
	rects: number[];
	coords: number[];
}

function drawJoints({
	available,
	count,
	random,
}: {
	available: Joint[];
	count: number;
	random: () => number;
}) {
	const chosen: Joint[] = [];
	while (available.length && chosen.length < count) {
		const index = Math.floor(random() * available.length);
		chosen.push(available.splice(index, 1)[0]);
	}
	return chosen;
}

function emptyPath(): PathFrame {
	return { curves: [], lines: [], rects: [], coords: [] };
}

function pathFrame({
	pose,
	path,
	width,
	height,
}: {
	pose: BodyPose;
	path: Joint[];
	width: number;
	height: number;
}) {
	const output = emptyPath();
	const edge = (Math.min(width, height) / 720) * 20;
	for (const [i, joint] of path.entries()) {
		const point = pose.points[joint.index];
		if (!point.valid || point.score <= 0) continue;
		const x = point.x * width;
		const y = point.y * height;
		const w = Math.abs(joint.startX - x);
		const h = Math.abs(joint.startY - y);
		const box = [joint.startX, joint.startY, x, y].map(Math.fround);
		output.coords.push(...box);
		if (w >= 0.5 && h >= 0.5 && w <= edge && h <= edge)
			output.rects.push(...box);

		const next = path[i + 1];
		if (!next || !(joint.line || joint.curve)) continue;
		const end = pose.points[next.index];
		if (!end.valid || end.score <= 0) continue;
		const line = [x, y, end.x * width, end.y * height].map(Math.fround);
		if (joint.line) output.lines.push(...line);
		// The endpoints are cast to vec4 before the control offsets are applied.
		if (joint.curve)
			output.curves.push(
				...line,
				Math.fround(line[0] + joint.dx),
				Math.fround(line[1] + joint.dy),
				Math.fround(line[2] - next.dx),
				Math.fround(line[3] - next.dy)
			);
	}
	return output;
}

export function bodyPathMotion({
	width,
	height,
	count = 0.4,
	texture = 0.5,
	skip = 0,
}: {
	width: number;
	height: number;
	count?: number;
	texture?: number;
	skip?: number;
}) {
	const random = luaRandom({ skip });
	const limit = Math.round(18 * count);
	const radius = (width / 1000) * (height / 1000) * 100;
	const offset = () => -radius + 2 * radius * random();
	let frame = -5;
	let selected: Joint[] = [];
	let path: Joint[] = [];
	let output = emptyPath();

	return ({ seconds, pose }: { seconds: number; pose: BodyPose | null }) => {
		// Warm-up counts draw calls, not elapsed video frames. The materials
		// keep their last uniforms until the next active call.
		if (seconds <= 0.001) frame = -5;
		const tick = frame++;
		if (tick < 0) return output;
		if (!pose) {
			selected = [];
			path = [];
			output = emptyPath();
			return output;
		}
		if (tick % 15 === 0) {
			const available: Joint[] = [];
			for (const [index, point] of pose.points.entries()) {
				if (!point.valid || point.score <= 0) continue;
				available.push({
					index,
					startX: point.x * width,
					startY: point.y * height,
					dx: 0,
					dy: 0,
					line: false,
					curve: false,
				});
			}
			selected = drawJoints({ available, count: limit, random });
			path = [];
		}
		if (tick % 3 === 0 && selected.length > 1)
			path = drawJoints({
				available: selected.slice(),
				count: selected.length,
				random,
			});

		// The last joint has no outgoing edge. Flags and offsets follow the
		// joint on each shuffle, and the two passes consume separate draws.
		if (tick % 5 === 0) {
			for (let i = 0; i < path.length - 1; i++) {
				path[i].line = random() < texture * texture;
				path[i].curve = random() < (2 - texture) * texture;
			}
		}
		if (tick % 10 === 0) {
			for (let i = 0; i < path.length - 1; i++) {
				path[i].dx = offset();
				path[i].dy = offset();
			}
		}
		output = pathFrame({ pose, path, width, height });
		return output;
	};
}
