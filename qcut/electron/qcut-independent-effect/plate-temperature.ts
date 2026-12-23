const fromCone = [
	[2.5384647792, -1.2936705478, -0.0401423207],
	[-0.1460159373, 1.1167394937, -0.0223477105],
	[-0.0422566092, -0.0716459795, 1.0225216605],
];
const toCone = [
	[0.4226580412, 0.4913566404, 0.0273644967],
	[0.0556908004, 0.9615562088, 0.0231893746],
	[0.0213792414, 0.0876439218, 0.9807434328],
];
// Robertson chromaticity coordinates at 25-mired intervals across the slider's range.
const locus = [
	[0.19032, 0.29326],
	[0.19462, 0.30141],
	[0.19962, 0.30921],
	[0.20525, 0.31647],
	[0.21142, 0.32312],
	[0.21807, 0.32909],
	[0.22511, 0.33439],
	[0.23247, 0.33904],
	[0.2401, 0.34308],
	[0.24792, 0.34655],
	[0.25591, 0.34951],
	[0.264, 0.352],
];
function coneWhite({ kelvin }: { kelvin: number }) {
	const index = Math.max(0, Math.min(locus.length - 1, 40000 / kelvin - 4));
	const lo = Math.min(locus.length - 2, Math.floor(index)),
		fraction = index - lo;
	const [u, v] = locus[lo].map(
		(value, i) => value + (locus[lo + 1][i] - value) * fraction
	);
	const x = (1.5 * u) / v,
		z = (2 + u - 4 * v) / v - 1 - x;
	return [
		0.8951 * x + 0.2664 - 0.1614 * z,
		-0.7502 * x + 1.7135 + 0.0367 * z,
		0.0389 * x - 0.0685 + 1.0296 * z,
	];
}
export function plateTemperature({ color }: { color: number }) {
	const t = 2 * color - 1;
	const target = coneWhite({
		kelvin: 6500 + t * (-1970 + t * (876 - 2630 * t)),
	});
	const white = coneWhite({ kelvin: 6500 });
	const m = fromCone.map((row) =>
		[0, 1, 2].map((c) =>
			row.reduce(
				(sum, x, j) => sum + ((x * target[j]) / white[j]) * toCone[j][c],
				0
			)
		)
	);
	return ({ frame }: { frame: Uint8Array }) => {
		if (t === 0) return;
		const out = new Uint8ClampedArray(
			frame.buffer,
			frame.byteOffset,
			frame.byteLength
		);
		for (let i = 0; i < frame.length; i += 4) {
			const r = frame[i],
				g = frame[i + 1],
				b = frame[i + 2];
			for (let c = 0; c < 3; c++)
				out[i + c] = m[c][0] * r + m[c][1] * g + m[c][2] * b;
		}
	};
}
