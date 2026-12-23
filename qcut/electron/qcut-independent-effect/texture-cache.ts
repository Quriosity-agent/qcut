interface CachedFrame {
	pixels: Buffer;
	rows?: Uint32Array;
}

function compact({
	frame,
	width,
	height,
}: {
	frame: Buffer;
	width: number;
	height: number;
}): CachedFrame {
	const ranges = new Uint32Array(height * 2);
	const stride = width * 4;
	let size = 0;
	for (let y = 0; y < height; y++) {
		const offset = y * stride;
		let start = offset,
			end = offset + stride;
		while (start < end && frame.readUInt32LE(start) === 0) start += 4;
		while (end > start && frame.readUInt32LE(end - 4) === 0) end -= 4;
		ranges[2 * y] = start;
		ranges[2 * y + 1] = end - start;
		size += end - start;
	}
	if (size + ranges.byteLength >= frame.byteLength) return { pixels: frame };
	const pixels = Buffer.allocUnsafeSlow(size);
	let used = 0;
	for (let r = 0; r < ranges.length; r += 2) {
		const offset = ranges[r],
			count = ranges[r + 1];
		if (count) used += frame.copy(pixels, used, offset, offset + count);
	}
	return { pixels, rows: ranges };
}

export function textureCache({
	width,
	height,
	budget,
	sparse = true,
}: {
	width: number;
	height: number;
	budget: { available: number };
	sparse?: boolean;
}) {
	const cached = new Map<number, CachedFrame>();
	const bytes = width * height * 4;
	let full = false;
	function store({ index, frame }: { index: number; frame: Buffer }) {
		if (sparse && frame.length !== bytes)
			throw new RangeError("Unexpected cached frame size.");
		if (full || cached.has(index)) return;
		const entry = sparse
			? compact({ frame, width, height })
			: { pixels: frame };
		const size = entry.rows
			? entry.pixels.byteLength + entry.rows.byteLength
			: bytes;
		// A rotating LRU would miss on every wrap of a strip larger than the pool.
		if (size > budget.available) {
			full = true;
			return;
		}
		budget.available -= size;
		cached.set(index, entry);
	}
	function restore({ index }: { index: number }) {
		const entry = cached.get(index);
		if (!entry) return;
		const { pixels, rows } = entry;
		if (!rows) return pixels;
		const output = Buffer.alloc(bytes);
		let start = 0;
		for (let k = 0; k < rows.length; k += 2) {
			const count = rows[k + 1];
			if (count) start += pixels.copy(output, rows[k], start, start + count);
		}
		return output;
	}
	return { store, restore };
}
