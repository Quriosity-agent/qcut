const f32 = Math.fround;
export function createProjector({
	width,
	height,
	value,
}: {
	width: number;
	height: number;
	value?: number;
}) {
	const range = (value ?? 0.25) * 4;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		if (input.length !== width * height * 4)
			throw new RangeError("Expected an RGBA frame.");
		const t = f32(Math.round(seconds * 1e6) / 1e6);
		const phase = f32(
			f32((t % 54321) * f32(12.9898)) + (t % 12345) * f32(78.233)
		);
		const random = f32(f32(Math.sin(phase)) * f32(43758.5453123));
		const offset =
			Math.round(
				(1 - 2 * (random - Math.floor(random))) * 0.003 * range * height * 256
			) / 256;
		const output = new Uint8ClampedArray(input);
		const rowBytes = width * 4;
		for (let y = 0; y < height; y++) {
			const source = Math.max(0, Math.min(height - 1, y + offset));
			const base = Math.floor(source);
			const top = base * rowBytes;
			const bottom = Math.min(base + 1, height - 1) * rowBytes;
			const fraction = source - base;
			for (let i = 0; i < rowBytes; i++) {
				if (i % 4 === 3) continue;
				output[y * rowBytes + i] =
					input[top + i] * (1 - fraction) + input[bottom + i] * fraction;
			}
		}
		return new Uint8Array(output.buffer);
	};
}
