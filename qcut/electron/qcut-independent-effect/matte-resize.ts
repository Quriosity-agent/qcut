interface Grid {
	width: number;
	height: number;
}
function axis({
	length,
	size,
	vertical = false,
}: {
	length: number;
	size: number;
	vertical?: boolean;
}) {
	const first = new Uint16Array(size),
		second = new Uint16Array(size),
		weight = new Uint16Array(size);
	for (let i = 0; i < size; i++) {
		// The vertical edge clamps both taps to the same row but still truncates each product.
		const source = Math.fround(((i + 0.5) * length) / size - 0.5);
		const src = vertical ? source : Math.max(0, source);
		const index = Math.floor(src);
		first[i] = Math.max(0, index);
		second[i] = Math.min(length - 1, index + 1);
		weight[i] = Math.round((src - index) * 2048);
	}
	return { first, second, weight };
}
export function matteSampler({ input, output }: { input: Grid; output: Grid }) {
	if (
		![input.width, input.height, output.width, output.height].every(
			(n) => Number.isInteger(n) && n >= 1 && n <= 1536
		)
	)
		throw new RangeError("Invalid matte sampling dimensions.");
	const { width, height } = output;
	const x = axis({ length: input.width, size: width });
	const y = axis({ length: input.height, size: height, vertical: true });
	const temp = new Uint16Array(width * input.height);
	const bytes = new Uint8Array(width * height);
	return ({ mask }: { mask: Uint8Array }) => {
		if (mask.length !== input.width * input.height)
			throw new RangeError("Invalid portrait matte.");
		for (let j = 0; j < input.height; j++) {
			const row = j * input.width;
			for (let i = 0; i < width; i++) {
				const a = mask[row + x.first[i]],
					b = mask[row + x.second[i]];
				temp[j * width + i] = (a * 2048 + (b - a) * x.weight[i]) >>> 4;
			}
		}
		for (let j = 0; j < height; j++) {
			const a = y.first[j] * width,
				b = y.second[j] * width,
				w = y.weight[j];
			for (let i = 0; i < width; i++) {
				const top = (temp[a + i] * (2048 - w)) >>> 16;
				const bottom = (temp[b + i] * w) >>> 16;
				bytes[j * width + i] = (top + bottom + 2) >>> 2;
			}
		}
		return bytes;
	};
}
