const f = Math.fround;
export function sampler({
	width,
	height,
	input,
}: {
	width: number;
	height: number;
	input: Uint8Array;
}) {
	return ({ x, y, channel }: { x: number; y: number; channel: number }) => {
		const px = Math.max(0, Math.min(width - 1, Math.round(x * 256) / 256));
		const py = Math.max(0, Math.min(height - 1, Math.round(y * 256) / 256));
		const x0 = Math.floor(px),
			y0 = Math.floor(py);
		const a = (y0 * width + x0) * 4 + channel;
		const b = a + (x0 + 1 < width ? 4 : 0),
			dy = y0 + 1 < height ? width * 4 : 0;
		const top = input[a] + (input[b] - input[a]) * (px - x0);
		const bottom = input[a + dy] + (input[b + dy] - input[a + dy]) * (px - x0);
		return top + (bottom - top) * (py - y0);
	};
}
// Match noise-sine.hpp's 24-bit phase grid. Tiny sine errors can select
// a different scanline when the texture hash wraps.
export function noiseSine({ x }: { x: number }) {
	const phase0 = x / (2 * Math.PI);
	const rem = (phase0 - Math.round(phase0)) * 2;
	const phase = f(Math.abs(rem - Math.round(rem)) * (rem >= 0 ? 1 : -1));
	const cell = Math.floor(Math.abs(phase) * 16777216) / 16777216;
	const gain = f(
		(cell === 0 ? Math.PI : Math.sin(Math.PI * cell) / cell) - 35e-9
	);
	return f(phase * gain);
}
