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
// Robertson u, v and the local isotherm slope at each reciprocal color temperature.
const locus = [
	[80, 0.1874, 0.28668, -0.40955],
	[90, 0.1888, 0.28997, -0.44278],
	[100, 0.19032, 0.29326, -0.47888],
	[125, 0.19462, 0.30141, -0.58204],
	[150, 0.19962, 0.30921, -0.70471],
	[175, 0.20525, 0.31647, -0.84901],
	[200, 0.21142, 0.32312, -1.0182],
	[225, 0.21807, 0.32909, -1.2168],
	[250, 0.22511, 0.33439, -1.4512],
	[275, 0.23247, 0.33904, -1.7298],
	[300, 0.2401, 0.34308, -2.0637],
	[325, 0.24792, 0.34655, -2.4681],
	[350, 0.25591, 0.34951, -2.9641],
	[375, 0.264, 0.352, -3.5814],
];
function coneWhite({ kelvin, tint = 0 }: { kelvin: number; tint?: number }) {
	const mired = 1e6 / kelvin;
	const upper = locus.findIndex(([point]) => point >= mired);
	const [m, u0, v0, s0] = locus[upper - 1],
		[n, u1, v1, s1] = locus[upper];
	const f = (mired - m) / (n - m);
	const a = (1 - f) / Math.hypot(1, s0),
		b = f / Math.hypot(1, s1);
	const dx = a + b,
		dy = a * s0 + b * s1;
	const shift = (0.01 * tint) / Math.hypot(dx, dy);
	const u = u0 + (u1 - u0) * f + dx * shift;
	const v = v0 + (v1 - v0) * f + dy * shift;
	const x = (1.5 * u) / v,
		z = (2 + u - 4 * v) / v - 1 - x;
	return [
		0.8951 * x + 0.2664 - 0.1614 * z,
		-0.7502 * x + 1.7135 + 0.0367 * z,
		0.0389 * x - 0.0685 + 1.0296 * z,
	];
}
export function temperatureMatrix({
	temperature,
	tint = 0,
}: {
	temperature: number;
	tint?: number;
}) {
	if (!Number.isFinite(temperature) || !Number.isFinite(tint))
		throw new RangeError("Invalid white balance.");
	if (!temperature && !tint)
		return [
			[1, 0, 0],
			[0, 1, 0],
			[0, 0, 1],
		];
	const t = Math.max(-1, Math.min(1, temperature));
	return illuminantMatrix({
		kelvin: 6500 + t * (-1970 + t * (876 - 2630 * t)),
		tint,
	});
}
export function illuminantMatrix({
	kelvin,
	tint = 0,
}: {
	kelvin: number;
	tint?: number;
}) {
	if (
		!Number.isFinite(kelvin) ||
		kelvin <= 0 ||
		!Number.isFinite(tint) ||
		1e6 / kelvin <= locus[0][0] ||
		1e6 / kelvin > locus[locus.length - 1][0]
	)
		throw new RangeError("Invalid illuminant.");
	const target = coneWhite({
		kelvin,
		tint: Math.max(-1, Math.min(1, tint)),
	});
	const white = coneWhite({ kelvin: 6500 });
	return fromCone.map((row) =>
		[0, 1, 2].map((c) =>
			row.reduce(
				(sum, x, j) => sum + ((x * target[j]) / white[j]) * toCone[j][c],
				0
			)
		)
	);
}
export function plateTemperature({ color }: { color: number }) {
	const t = 2 * color - 1;
	const m = temperatureMatrix({ temperature: t });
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
