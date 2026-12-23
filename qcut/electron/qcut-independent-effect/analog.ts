import { noiseSine, sampler } from "./channel-texture.js";
import { interpolatedAxis } from "./raster.js";
const f = Math.fround;
function gradient({
	x,
	y,
	dx,
	dy,
}: {
	x: number;
	y: number;
	dx: number;
	dy: number;
}) {
	const seed = (((34 * y + 1) * y) % 289) + x;
	const rank = ((34 * seed + 1) * seed) % 289;
	const slope = 2 * ((rank % 41) / 41) - 1;
	const gy = Math.abs(slope) - 0.5;
	const gx = slope - Math.floor(slope + 0.5);
	const strength = Math.max(0, 0.5 - dx * dx - dy * dy);
	return (
		strength ** 4 *
		(1.792842914 - 0.853734721 * (gx * gx + gy * gy)) *
		(gx * dx + gy * dy)
	);
}
// Sample the three corners of a skewed triangular lattice.
function simplex({ x, y = 0 }: { x: number; y?: number }) {
	const skew = (x + y) * 0.366025403784439;
	const u = Math.floor(x + skew),
		v = Math.floor(y + skew);
	const offset = (u + v) * 0.211324865405187;
	const dx = x - u + offset,
		dy = y - v + offset;
	const a = dx > dy ? 1 : 0,
		b = 1 - a;
	const m = ((u % 289) + 289) % 289,
		n = ((v % 289) + 289) % 289;
	return (
		130 *
		(gradient({ x: m, y: n, dx, dy }) +
			gradient({
				x: m + a,
				y: n + b,
				dx: dx + 0.211324865405187 - a,
				dy: dy + 0.211324865405187 - b,
			}) +
			gradient({
				x: m + 1,
				y: n + 1,
				dx: dx - 0.577350269189626,
				dy: dy - 0.577350269189626,
			}))
	);
}
function envelope({ t }: { t: number }) {
	return Math.max(0, 2 * ((t + 10) % 10) - 19) ** 3;
}
export function createAnalog({
	width,
	height,
	values = [],
}: {
	width: number;
	height: number;
	values?: readonly (number | undefined)[];
}) {
	const speed = values[0] ?? 0.33;
	const rows = interpolatedAxis({ length: height, other: width, invert: true });
	const cols = interpolatedAxis({ length: width, other: height });
	const unit = 320 / Math.max(width, height);
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const t = f((Math.round(seconds * 1e6) / 1e6) * (0.5 + 1.5 * speed));
		const osc = f(noiseSine({ x: t }) * 50);
		const fast = simplex({ x: osc, y: osc });
		const slow = Math.min(1, Math.abs(simplex({ x: t / 20 })));
		const roll = envelope({ t }),
			flicker = envelope({ t: t - 3 }),
			jump = envelope({ t: t - 7 });
		const repeat = f(t + 100);
		const shock =
			repeat % 3 >= 2.92
				? Math.abs(Math.sin(f(f(Math.PI * 12.5) * repeat))) * 40 * (slow + 0.3)
				: 0;
		const scale = (1 + shock + 50 * (roll + jump) * fast) ** 2;
		const separation =
			(t % 5 >= 4 ? Math.abs(Math.sin(t * Math.PI)) * 0.25 * slow : 0) +
			5 * flicker * fast;
		const dx = Math.cos(0.5784902357984) * separation * width;
		const dy = Math.sin(0.5784902357984) * separation * height;
		const snow = 255 * (slow * 0.2 + (roll + flicker * 5 + jump * 10) * fast);
		const draw = sampler({ width, height, input });
		const dest = new Uint8ClampedArray(input);
		for (let j = 0; j < height; j++) {
			const v = rows[j];
			const slip = -0.2 * simplex({ x: f((v - t) * 3) });
			const shift =
				slip ** 3 * scale +
				simplex({ x: f((v - t) * 50) }) * flicker * fast * 0.05;
			const y = v - t * jump * 50 * fast;
			const row = (1 - (y - Math.floor(y))) * height - 0.5;
			const red = 1 + 0.2 * Math.sin(v * 800),
				green = 1 + 0.2 * Math.cos(v * 800);
			const d = f(Math.floor(v * height * unit) * t);
			for (let i = 0; i < width; i++) {
				const u = cols[i] + shift;
				const col = (u - Math.floor(u)) * width - 0.5;
				const h = f(Math.floor(cols[i] * width * unit) * t);
				const seed = f(
					noiseSine({ x: f(f(h * f(1.389)) + d * f(30.28)) }) * f(753.39032)
				);
				const noise = (seed - Math.floor(seed)) * snow;
				const p = (j * width + i) * 4;
				dest[p] = red * draw({ x: col + dx, y: row - dy, channel: 0 }) + noise;
				dest[p + 1] = green * draw({ x: col, y: row, channel: 1 }) + noise;
				dest[p + 2] =
					red * draw({ x: col - dx, y: row + dy, channel: 2 }) + noise;
			}
		}
		return new Uint8Array(dest.buffer);
	};
}
