import { rotate, transform, type Basis, type Vec } from "./face-rotation.js";
import {
	cameraProjection,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { luaRandom } from "./lua-random.js";
import type { HeartRig } from "./heart-scene.js";

interface Heart {
	id: number;
	axes: Basis;
	position: Vec;
	velocity: Vec;
	start: number;
	opacity: number;
}

interface Emitter {
	side: 0 | 1;
	slow: boolean;
	next?: number;
}

// 15 updates of visibility, at least two ticks between fast shots and six between slow shots.
export const maxHearts = 2 * (Math.ceil(15 / 2) + Math.ceil(15 / 6));

function add({ a, b }: { a: Vec; b: Vec }): Vec {
	return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function normalized({
	direction: [x, y, z],
	length,
}: {
	direction: Vec;
	length: number;
}): Vec {
	const norm = Math.hypot(x, y, z);
	if (!Number.isFinite(norm) || norm < 1e-6)
		throw new RangeError("Invalid heart direction.");
	const scale = length / norm;
	return [x * scale, y * scale, z * scale];
}

// Transport each tangent by the shortest turn so a recycled sprite retains its roll.
function faceCamera({
	axes: [a, b, c],
	position,
}: Pick<Heart, "axes" | "position">): Basis {
	const target = normalized({ direction: position, length: -1 });
	const sum = add({ a: c, b: target });
	const denominator =
		1 + c[0] * target[0] + c[1] * target[1] + c[2] * target[2];
	if (denominator < 1e-6) return [a, [-b[0], -b[1], -b[2]], target];
	function transported({ vector: [x, y, z] }: { vector: Vec }): Vec {
		const k = (x * target[0] + y * target[1] + z * target[2]) / denominator;
		return [x - sum[0] * k, y - sum[1] * k, z - sum[2] * k];
	}
	return [transported({ vector: a }), transported({ vector: b }), target];
}

function visible({ heart, projection }: { heart: Heart; projection: Vec }) {
	const { axes, position } = heart;
	const [x, y, z] = add({
		a: position,
		b: transform({ axes, point: position }),
	});
	const depth = -z;
	return (
		depth > 0 &&
		Math.abs(x * projection[0]) <= 1.05 * depth &&
		Math.abs(y * projection[1]) <= 1.05 * depth &&
		Math.abs(0.5002 - 0.20002 / depth) <= 0.51
	);
}

function simulation({ rig, projection }: { rig: HeartRig; projection: Vec }) {
	const random = luaRandom();
	const emitters: Emitter[] = [
		{ side: 0, slow: false },
		{ side: 0, slow: true },
		{ side: 1, slow: false },
		{ side: 1, slow: true },
	];
	const idle = rig.pool.map((axes, id) => ({ axes, id }));
	const active: Heart[] = [];
	let created = idle.length;
	let previous: ReturnType<typeof storedFaceCamera> | undefined;
	let time = 0;
	function schedule({ emitter }: { emitter: Emitter }) {
		const span = emitter.slow ? 0.2 : 0.05;
		emitter.next = time + span + random() * (emitter.slow ? 0.2 : 0.1);
	}
	function update({
		camera,
	}: {
		camera?: ReturnType<typeof storedFaceCamera>;
	}) {
		if (camera) {
			for (const emitter of emitters) {
				const due = emitter.next !== undefined && emitter.next <= time;
				if (emitter.next === undefined || due) schedule({ emitter });
				if (!due || !previous) continue;
				const { side, slow } = emitter;
				const { axes, origin } = previous;
				const position = add({
					a: origin,
					b: transform({ axes, point: rig.offsets[side] }),
				});
				const direction = transform({ axes, point: rig.directions[side] });
				const item = idle.pop() ?? { axes: rotate({}), id: created++ };
				active.push({
					...item,
					position,
					velocity: normalized({ direction, length: slow ? 0.71 : 1.17 }),
					start: time,
					opacity: 1,
				});
			}
			previous = camera;
		}
		for (let index = active.length - 1; index >= 0; index--) {
			const heart = active[index];
			heart.opacity = 1 - 2 * (time - heart.start);
			if (heart.opacity <= 0 || !visible({ heart, projection })) {
				active.splice(index, 1);
				idle.push({ id: heart.id, axes: heart.axes });
				continue;
			}
			heart.position = add({ a: heart.position, b: heart.velocity });
			heart.axes = faceCamera(heart);
		}
		if (active.length > maxHearts)
			throw new RangeError("Heart draw limit exceeded.");
		time += 1 / 30;
		return [...active].sort(({ id: left }, { id: right }) => left - right);
	}
	return update;
}

export function heartEmitter({
	rig,
	width,
	height,
}: {
	rig: HeartRig;
	width: number;
	height: number;
}) {
	const projection = cameraProjection({ width, height, verticalFov: true });
	let update = simulation({ rig, projection });
	let last = -1;
	return ({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) => {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid heart timeline.");
		const camera = sample?.camera
			? storedFaceCamera({ matrix: sample.camera })
			: undefined;
		if (last < 0 || seconds < last) {
			if (last >= 0) update = simulation({ rig, projection });
			update({ camera });
		}
		last = seconds;
		return update({ camera });
	};
}
