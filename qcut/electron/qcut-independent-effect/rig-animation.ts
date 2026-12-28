import {
	meshFloats,
	meshObjects,
	meshRecords,
	meshVector,
} from "./skinned-mesh.js";
import type { RigNode } from "./scene-rig.js";
import { luaRandom } from "./lua-random.js";

export interface TransformTrack {
	times: Float32Array;
	values: Float32Array;
	eulerAxis?: 0 | 1 | 2;
}
interface RigClip {
	duration: number;
	tracks: Map<string, TransformTrack>;
}
function check(value: boolean): asserts value {
	if (!value) throw new RangeError("Invalid accessory animation.");
}

export function rigClip({ bytes }: { bytes: Buffer }): RigClip {
	const [object] = meshObjects({ bytes });
	check(object.type === 0xa7804d85);
	const field = object.fields();
	const duration = field(0x4d1000b, 5).readDoubleLE();
	check(duration > 0 && duration <= 600);
	const tracks = new Map<string, TransformTrack>();
	const channels = meshRecords({
		bytes: field(0x1ebb3b4d, 34),
		type: 0x3126bffa,
		limit: 256,
	});
	for (const sample of channels) {
		const name = meshVector({
			bytes: sample(0x4f96440d, 0),
			width: 1,
		}).toString("utf8");
		const property = meshVector({
			bytes: sample(0x72232ceb, 0),
			width: 1,
		}).toString("utf8");
		const euler = property === "Transform.localEulerAngle";
		check(
			!tracks.has(name) &&
				(euler || (name.length > 0 && property === "Transform.localMatrix"))
		);
		const times = meshFloats(
			meshVector({ bytes: sample(0xba5ceb90, 24), width: 4 })
		);
		const values = meshFloats(
			meshVector({ bytes: sample(0x0a13a11e, 24), width: 4 })
		);
		check(
			times.length > 0 &&
				times.length <= 65536 &&
				times.length === sample(0xb92cb877, 3).readUInt32LE() &&
				times.length * (euler ? 3 : 10) === values.length
		);
		check(
			times[0] >= 0 &&
				times[times.length - 1] <= duration + 1e-4 &&
				times.every((v, j) => j === 0 || v > times[j - 1])
		);
		if (euler) {
			// A single-axis angle curve preserves whole turns. Mixed axes require the authored rotation order.
			const axes = ([0, 1, 2] as const).filter((axis) =>
				times.some((_, i) => values[3 * i + axis] !== 0)
			);
			check(axes.length <= 1);
			tracks.set(name, { times, values, eulerAxis: axes[0] ?? 0 });
		} else tracks.set(name, { times, values });
	}
	return { duration, tracks };
}

export function sampleRig({
	track,
	seconds,
	node,
}: {
	track: TransformTrack;
	seconds: number;
	node: RigNode;
}) {
	const { times, values } = track;
	let low = 0,
		high = times.length - 1;
	while (high - low > 1) {
		const mid = (low + high) >>> 1;
		if (times[mid] <= seconds) low = mid;
		else high = mid;
	}
	const mix =
		low === high
			? 0
			: Math.min(
					1,
					Math.max(0, (seconds - times[low]) / (times[high] - times[low]))
				);
	if (track.eulerAxis !== undefined) {
		const axis = track.eulerAxis;
		const angle =
			values[low * 3 + axis] * (1 - mix) + values[high * 3 + axis] * mix;
		const half = (angle * Math.PI) / 360;
		node.rotation.fill(0);
		node.rotation[axis] = Math.sin(half);
		node.rotation[3] = Math.cos(half);
		return;
	}
	const start = low * 10,
		end = high * 10;
	for (let i = 0; i < 3; i++) {
		node.scale[i] = values[start + i] * (1 - mix) + values[end + i] * mix;
		node.position[i] =
			values[start + 7 + i] * (1 - mix) + values[end + 7 + i] * mix;
	}
	let dot = 0;
	for (let i = 3; i < 7; i++) dot += values[start + i] * values[end + i];
	const aligned = dot < 0 ? -mix : mix;
	for (let j = 0; j < 4; j++)
		node.rotation[j] =
			values[start + 3 + j] * (1 - mix) + values[end + 3 + j] * aligned;
	const length = Math.hypot(...node.rotation);
	check(length > 1e-5);
	for (let j = 0; j < 4; j++) node.rotation[j] /= length;
}

export interface RigController {
	root: number;
	clip: number;
	targets: readonly (readonly [string, number])[];
}

export function rigMotion({
	nodes,
	controllers,
	clips,
	seed = 1,
}: {
	nodes: ReadonlyMap<number, RigNode>;
	controllers: readonly RigController[];
	clips: readonly RigClip[];
	seed?: number;
}) {
	const random = luaRandom({ seed });
	const bound = controllers.map(({ clip, targets, root }, index) => {
		const animation = clips[clip];
		check(!!animation && nodes.has(root));
		const bindings = targets.map(([name, id]) => {
			const node = nodes.get(id);
			const track = animation.tracks.get(name);
			check(!!node && !!track);
			return { node, track };
		});
		return {
			bindings,
			duration: animation.duration,
			phase: random() * (index + 1) + random(),
		};
	});
	return ({
		seconds,
		delta,
		speed,
		offsets,
		seekOnly = false,
	}: {
		seconds: number;
		delta: number;
		speed: number;
		offsets?: readonly number[];
		seekOnly?: boolean;
	}) => {
		for (const [k, { bindings, duration, phase }] of bound.entries()) {
			// The animator advances once after the absolute seek. The first draw still uses the bind frame.
			if (offsets && seconds * speed < offsets[k]) continue;
			const time = offsets
				? Math.max(0, seconds * speed - offsets[k])
				: (seconds + phase) * speed;
			const sample = seekOnly
				? Math.fround(time % duration)
				: delta === 0
					? 0
					: Math.fround((Math.fround(time % duration) + delta) % duration);
			for (const binding of bindings)
				sampleRig({ ...binding, seconds: sample });
		}
	};
}
