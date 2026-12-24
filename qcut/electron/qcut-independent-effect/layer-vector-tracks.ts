import type { FrameTime } from "./layer-composition.js";

export interface VectorLayout {
	name: string;
	width: 3 | 4;
	count: number;
}
export interface VectorTrack extends VectorLayout {
	sample: (frame: FrameTime) => readonly number[] | Float32Array;
}

export function vectorTracks() {
	const tracks: VectorTrack[] = [];
	let floats = 0;
	function append({ samples }: { samples: readonly VectorTrack[] }) {
		const names = new Set<string>();
		let count = 0;
		if (samples.length > 4) throw new RangeError("Too many vector tracks.");
		const layouts = samples.map(({ name, width, count: size }) => {
			if (
				!/^[a-zA-Z_][a-zA-Z_0-9]{0,63}$/.test(name) ||
				names.has(name) ||
				(width !== 3 && width !== 4) ||
				!Number.isInteger(size) ||
				size < 1 ||
				size > 512
			)
				throw new RangeError("Invalid vector track.");
			names.add(name);
			count += size * width;
			return { name, width, count: size };
		});
		if (floats + count > 16384 - 48 * 8)
			throw new RangeError("Oversized effect parameters.");
		floats += count;
		for (const [index, layout] of layouts.entries())
			tracks.push({ ...layout, sample: samples[index].sample });
		return layouts;
	}
	function write({
		frame,
		buffer,
		offset,
	}: {
		frame: FrameTime;
		buffer: Buffer;
		offset: number;
	}) {
		let cursor = offset;
		for (const track of tracks) {
			const data = track.sample(frame);
			if (data.length !== track.width * track.count)
				throw new RangeError("Unexpected vector sample length.");
			for (const value of data) {
				if (!Number.isFinite(Math.fround(value)))
					throw new RangeError("Invalid vector sample.");
				buffer.writeFloatLE(value, cursor);
				cursor += 4;
			}
		}
	}
	return {
		append,
		write,
		get bytes() {
			return floats * 4;
		},
	};
}
