interface Grid {
	width: number;
	height: number;
}

export function closePortraitMask({
	width,
	height,
	radius,
}: Grid & { radius: number }) {
	if (
		![width, height, radius].every(Number.isSafeInteger) ||
		width < 1 ||
		height < 1 ||
		Math.max(width, height) > 4096 ||
		width * height > 128 * 4096 ||
		radius < 1 ||
		radius > 32
	)
		throw new RangeError("Invalid closing kernel.");
	const pitch = width + 2 * radius,
		rows = height + 2 * radius;
	const mask = new Uint8Array(pitch * rows),
		temporary = new Uint8Array(mask.length),
		closed = new Uint8Array(width * height);
	const diameter = radius * 2 + 1;
	function pass({ vertical, erode }: { vertical: boolean; erode: boolean }) {
		const source = vertical ? temporary : mask;
		const target = vertical ? mask : temporary;
		const stride = vertical ? pitch : 1;
		const lines = vertical ? pitch : rows;
		const length = vertical ? rows : pitch;
		const threshold = erode ? diameter : 1;
		for (let line = 0; line < lines; line++) {
			const base = vertical ? line : line * pitch;
			let sum = 0;
			for (let i = 0; i < length + radius; i++) {
				if (i < length) sum += source[base + i * stride];
				if (i >= diameter) sum -= source[base + (i - diameter) * stride];
				if (i >= radius)
					target[base + (i - radius) * stride] = Number(sum >= threshold);
			}
		}
	}
	return ({ bytes }: { bytes: Uint8Array }) => {
		if (bytes.length !== closed.length)
			throw new RangeError("Truncated portrait mask.");
		// Extend before dilation so the erosion preserves a subject touching the canvas boundary.
		mask.fill(0);
		for (let y = 0; y < height; y++) {
			const row = (y + radius) * pitch + radius;
			for (let x = 0; x < width; x++)
				mask[row + x] = Number(bytes[y * width + x] !== 0);
		}
		pass({ vertical: false, erode: false });
		pass({ vertical: true, erode: false });
		pass({ vertical: false, erode: true });
		pass({ vertical: true, erode: true });
		for (let y = 0; y < height; y++) {
			const row = (y + radius) * pitch + radius;
			closed.set(mask.subarray(row, row + width), y * width);
		}
		return closed;
	};
}
