const REFRESH = Buffer.from([1]);
const RESIDENT = Buffer.from([0]);
const MAX_SNAPSHOT_BYTES = 96 * 1024 * 1024;

export function textureRouter({
	count,
	size,
}: {
	count: number;
	size: number;
}) {
	if (
		!Number.isInteger(count) ||
		count < 1 ||
		count > 10 ||
		!Number.isSafeInteger(size) ||
		size < 1
	)
		throw new Error("Invalid template texture dimensions.");
	const cache: Buffer[] = [];
	const retain = count * size <= MAX_SNAPSHOT_BYTES;
	const indices = Array.from({ length: count }, (_, i) => i);
	return ({
		input,
		slots,
		active = indices,
	}: {
		input: Uint8Array;
		slots?: readonly Uint8Array[];
		active?: readonly number[];
	}) => {
		if (slots && slots.length !== count)
			throw new Error("Incorrect template input count.");
		if (
			active.length === 0 ||
			active.some((i) => !Number.isInteger(i) || i < 0 || i >= count)
		)
			throw new Error("Invalid template binding.");
		const frames = indices.map((i) => {
			const plane = slots ? slots[i] : input;
			if (!(plane instanceof Uint8Array) || plane.byteLength !== size)
				throw new Error("Invalid template input plane.");
			return Buffer.from(plane.buffer, plane.byteOffset, size);
		});
		// Resolve all cache hits before assigning a miss: an earlier miss must not evict a later hit.
		const route = Buffer.alloc(count);
		const used = new Set<number>();
		const missing = new Map<number, Buffer>();
		for (const index of active) {
			const frame = frames[index];
			const hit = cache.findIndex((bytes) => bytes.equals(frame));
			if (hit < 0) missing.set(index, frame);
			else {
				route[index] = hit;
				used.add(hit);
			}
		}
		const uploads = new Map<number, Buffer>();
		for (const [index, frame] of missing) {
			let unit = indices.find((i) => uploads.get(i)?.equals(frame));
			if (unit === undefined) {
				unit = indices.find((i) => !used.has(i));
				if (unit === undefined) throw new Error("No free template texture.");
				uploads.set(unit, frame);
				used.add(unit);
			}
			route[index] = unit;
		}
		for (const i of indices)
			if (!active.includes(i)) route[i] = route[active[0]];
		const packets: Uint8Array[] = [route];
		for (const unit of indices) {
			if (!used.has(unit)) continue;
			const frame = uploads.get(unit);
			if (!frame) {
				packets.push(RESIDENT);
				continue;
			}
			if (retain) {
				// Callers often recycle the same buffer for every decoded frame.
				const snapshot = cache[unit] ?? Buffer.allocUnsafe(size);
				frame.copy(snapshot);
				cache[unit] = snapshot;
			}
			packets.push(REFRESH, frame);
		}
		return packets;
	};
}
