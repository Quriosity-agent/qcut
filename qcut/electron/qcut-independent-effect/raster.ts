function roundBits({
	value,
	bits,
	extended = false,
}: {
	value: number;
	bits: number;
	extended?: boolean;
}) {
	if (!value) return value;
	const scaling = 2 ** (bits - 1 - Math.floor(Math.log2(Math.abs(value))));
	const scaled = value * scaling;
	const r = extended ? scaled * 4 : scaled;
	const floor = Math.floor(r);
	const nearest = r - floor === 0.5 ? floor + (floor % 2) : Math.round(r);
	return (extended ? Math.round(nearest / 4) : nearest) / scaling;
}

// Match the 32-pixel interpolation blocks in ae-raster.hpp. A single
// division per pixel shifts cell boundaries at sizes such as 960x540.
export function interpolatedAxis({
	length,
	other,
	invert = false,
}: {
	length: number;
	other: number;
	invert?: boolean;
}) {
	const invArea = roundBits({
		value: roundBits({ value: 1 / (length * other), bits: 28 }),
		bits: 25,
	});
	const slope = invArea * other;
	const rounded = ({ value }: { value: number }) =>
		Math.fround(roundBits({ value, bits: 27, extended: true }));
	const step = rounded({ value: slope });
	const coords = new Float32Array(length);
	const bits = new Uint32Array(coords.buffer);
	for (let start = 0; start < length; start += 32) {
		const origin = rounded({
			value: invert ? 1 - start * slope : start * slope,
		});
		for (let i = start; i < Math.min(start + 32, length); i++) {
			const value = origin + (i - start + 0.5) * (invert ? -step : step);
			coords[i] = value;
			if (coords[i] > value) bits[i]--;
		}
	}
	return coords;
}
