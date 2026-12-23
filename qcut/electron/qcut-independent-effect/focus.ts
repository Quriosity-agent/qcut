export type FocusKind = "heartbeat" | "focus-in";
interface Options {
	kind: FocusKind;
	width: number;
	height: number;
	value?: number;
	secondaryValue?: number;
}
interface Frame {
	input: Uint8Array;
	seconds: number;
}
interface Pixel {
	red: number;
	green: number;
	blue: number;
}
interface Surface {
	input: Uint8Array;
	width: number;
	height: number;
}

function sample({
	surface,
	pixel,
	x,
	y,
}: {
	surface: Surface;
	pixel: Pixel;
	x: number;
	y: number;
}) {
	const { width, height, input } = surface;
	const col = Math.min(width - 1, Math.max(0, Math.round(x * 256) / 256)),
		row = Math.min(height - 1, Math.max(0, Math.round(y * 256) / 256));
	const x0 = Math.floor(col),
		y0 = Math.floor(row);
	const fx = col - x0,
		fy = row - y0;
	const a = (y0 * width + x0) * 4,
		b = x0 + 1 < width ? a + 4 : a,
		c = y0 + 1 < height ? a + width * 4 : a,
		d = c + (b - a);
	const wa = (1 - fx) * (1 - fy),
		wb = fx * (1 - fy),
		wc = (1 - fx) * fy,
		wd = fx * fy;
	pixel.red = input[a] * wa + input[b] * wb + input[c] * wc + input[d] * wd;
	pixel.green =
		input[a + 1] * wa +
		input[b + 1] * wb +
		input[c + 1] * wc +
		input[d + 1] * wd;
	pixel.blue =
		input[a + 2] * wa +
		input[b + 2] * wb +
		input[c + 2] * wc +
		input[d + 2] * wd;
}

function renderHeartbeat({
	surface,
	time,
}: {
	surface: Surface;
	time: number;
}) {
	const phase = Math.fround(time) % 1;
	const pulse = Math.max(0, 1 - Math.abs(phase - 0.58) / 0.34);
	const radius = Math.floor(pulse * 25);
	const gain = 1 + 0.6 * Math.max(0, 1 - Math.abs(phase - 0.7) / 0.3);
	const { width, height, input } = surface;
	if (!radius && gain === 1) return new Uint8Array(input);
	const output = new Uint8ClampedArray(input);
	const zoom =
		phase < 0.2
			? 0.8 + phase * 0.5
			: phase < 0.4
				? 0.9
				: Math.min(1, 0.8 + phase * 0.25);
	const normalization = gain / (2 * radius + 1);
	const halfX = (width - 1) / 2,
		halfY = (height - 1) / 2;
	const inverseRadius = 2 / Math.sqrt(width * width + height * height);
	const pixel = { red: 0, green: 0, blue: 0 };
	let at = 0;
	for (let row = 0; row < height; row++) {
		const ry = (row - halfY) * zoom;
		for (let col = 0; col < width; col++) {
			const rx = (col - halfX) * zoom;
			const distance = Math.sqrt(rx * rx + ry * ry);
			const step = distance
				? (5 * (distance * inverseRadius) ** 0.85) / distance
				: 0;
			// The center tap is always unscaled. Only the moving pair samples zoom.
			let red = input[at],
				green = input[at + 1],
				blue = input[at + 2];
			for (let index = -radius; index <= radius; index++) {
				if (!index) continue;
				const factor = 1 + index * step;
				sample({
					surface,
					pixel,
					x: halfX + rx * factor,
					y: halfY + ry * factor,
				});
				red += pixel.red;
				green += pixel.green;
				blue += pixel.blue;
			}
			output[at] = red * normalization;
			output[at + 1] = green * normalization;
			output[at + 2] = blue * normalization;
			at += 4;
		}
	}
	return new Uint8Array(output.buffer);
}
interface Aperture {
	x: number[];
	y: number[];
}
function aperture({
	cx,
	cy,
	width,
	height,
	ratio,
	radius,
}: {
	cx: number;
	cy: number;
	width: number;
	height: number;
	ratio: number;
	radius: number;
}) {
	const x0 = Math.max(0, cx - radius),
		y0 = Math.max(0, cy - radius);
	const w = Math.min(width, cx + radius) - x0 + 0.0001,
		h = Math.min(height, cy + radius) - y0 + 0.0001;
	const taps: Aperture = { x: [], y: [] };
	const limit = Math.floor(radius);
	for (let i = -limit; i <= limit; i++) {
		const x = Math.abs((Math.min(width, Math.max(0, cx + i)) - x0) / w - 0.5);
		for (let j = -limit; j <= limit; j++) {
			const y = 1.4 * ((Math.min(height, Math.max(0, cy + j)) - y0) / h - 0.5);
			if (x >= 0.49 - y * y) continue;
			taps.x.push(i * ratio);
			taps.y.push(-j * ratio);
		}
	}
	return taps;
}

function renderFocus({
	surface,
	radius,
}: {
	surface: Surface;
	radius: number;
}) {
	const { width, height, input } = surface;
	if (radius < 1) return new Uint8Array(input);
	const ratio = Math.min(width, height) / 720;
	const bounds = {
		width: width / ratio,
		height: height / ratio,
		radius,
		ratio,
	};
	const center = aperture({ ...bounds, cx: radius, cy: radius });
	const edgeMasks = new Map<number, Aperture>();
	const pixel = { red: 0, green: 0, blue: 0 };
	const output = new Uint8ClampedArray(input);
	const base = 255 * 255;
	let at = 0;
	for (let row = 0; row < height; row++) {
		const cy = (height - row - 0.5) / ratio;
		const y = cy < radius || cy > bounds.height - radius ? row + 1 : 0;
		for (let col = 0; col < width; col++) {
			const cx = (col + 0.5) / ratio;
			const x = cx < radius || cx > bounds.width - radius ? col + 1 : 0;
			const key = y * (width + 1) + x;
			let taps = center;
			if (key) {
				const existing = edgeMasks.get(key);
				taps = existing ?? aperture({ ...bounds, cx, cy });
				if (!existing) edgeMasks.set(key, taps);
			}
			// The original pixel is weighted quadratically. The aperture, including
			// the center sample, uses fourth powers to favor bright defocused details.
			let wr = Math.max(0.001 * base, input[at] ** 2) * base,
				wg = Math.max(0.001 * base, input[at + 1] ** 2) * base,
				wb = Math.max(0.001 * base, input[at + 2] ** 2) * base;
			let red = input[at] * wr,
				green = input[at + 1] * wg,
				blue = input[at + 2] * wb;
			for (let i = 0; i < taps.x.length; i++) {
				sample({ surface, pixel, x: col + taps.x[i], y: row + taps.y[i] });
				const rr = pixel.red * pixel.red,
					gg = pixel.green * pixel.green,
					bb = pixel.blue * pixel.blue;
				const r = rr * rr,
					g = gg * gg,
					b = bb * bb;
				wr += r;
				wg += g;
				wb += b;
				red += pixel.red * r;
				green += pixel.green * g;
				blue += pixel.blue * b;
			}
			output[at] = red / wr;
			output[at + 1] = green / wg;
			output[at + 2] = blue / wb;
			at += 4;
		}
	}
	return new Uint8Array(output.buffer);
}
export function createFocus(options: Options) {
	const { kind, width, height, value, secondaryValue } = options;
	const rate =
		kind === "heartbeat"
			? 0.5 + 1.5 * (value ?? 0.33)
			: value === undefined
				? 1
				: 0.5 + 1.5 * value;
	return ({ input, seconds }: Frame) => {
		if (input.length !== width * height * 4)
			throw new RangeError("Expected an RGBA frame.");
		const time = (Math.round(seconds * 1e6) / 1e6) * rate;
		const surface = { width, height, input };
		if (kind === "heartbeat") return renderHeartbeat({ surface, time });
		const radius = Math.fround(
			6 * Math.fround(2 * (secondaryValue ?? 0.5) * (1 - time / 3))
		);
		return renderFocus({ surface, radius });
	};
}
