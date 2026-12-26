import { seekSeconds } from "./effect-clock.js";
export type WarpKind =
	| "fisheye"
	| "wide-angle"
	| "gentle-zoom"
	| "lens-zoom"
	| "light-shake"
	| "tremble"
	| "ripple"
	| "swing-ii";

interface WarpSettings {
	kind: WarpKind;
	width: number;
	height: number;
	value: number;
	secondaryValue?: number;
}

interface WarpFrame {
	input: Uint8Array;
	output: Uint8Array;
	seconds: number;
}

const f32 = Math.fround;

// Texture coordinates land on 1/256 pixel boundaries, including taps on the clamped edges.
function sample({
	input,
	output,
	width,
	height,
	at,
	x,
	y,
	preserveAlpha,
}: Omit<WarpFrame, "seconds"> &
	Pick<WarpSettings, "width" | "height"> & {
		at: number;
		x: number;
		y: number;
		preserveAlpha: boolean;
	}) {
	const u = Math.min((width - 1) * 256, Math.max(0, Math.round(x * 256)));
	const v = Math.min((height - 1) * 256, Math.max(0, Math.round(y * 256)));
	const i = u >>> 8;
	const j = v >>> 8;
	const p = (i + j * width) * 4;
	const q = p + (i + 1 < width ? 4 : 0);
	const down = j + 1 < height ? width * 4 : 0;
	const fx = u & 255;
	const fy = v & 255;
	const channels = preserveAlpha ? 3 : 4;
	for (let c = 0; c < channels; c++) {
		const a = (256 - fx) * input[p + c] + fx * input[q + c];
		const b = (256 - fx) * input[p + down + c] + fx * input[q + down + c];
		const total = a * (256 - fy) + b * fy;
		output[at + c] = (total + 32767 + ((total >>> 16) & 1)) >>> 16;
	}
	if (preserveAlpha) output[at + 3] = input[at + 3];
}

function lensScale({ time, range }: { time: number; range: number }) {
	const phase = time % 5.3;
	const release = phase - 2.7;
	let amplitude: number;
	if (phase < 2.4) amplitude = Math.sin((phase * Math.PI) / 4.8);
	else if (phase < 2.5) amplitude = 1;
	else if (phase < 2.7) amplitude = Math.cos(((phase - 2.5) * Math.PI) / 0.4);
	else
		amplitude =
			-0.06 * Math.sin(4 * Math.PI * release) * Math.exp(-5 * release);
	return 1 / f32(1 + 3 * range * amplitude);
}

// The translation clock advances at ten ticks/s, independently of angular speed.
const dx = [-1, -1, 1, 1, 0, 1, 1, -1, -1, 0];
const dy = [1, -1, -1, 1, 0, 1, -1, -1, 1, 0];

function transform({
	kind,
	width,
	height,
	value,
	secondaryValue,
	seconds,
}: WarpSettings & { seconds: number }) {
	const time = f32(seconds) * (0.5 + 1.5 * f32(value));
	if (kind === "light-shake" || kind === "tremble") {
		const seek = seekSeconds({ seconds });
		const tick = Math.floor(seek * 10) % 10;
		return {
			scale: 1,
			angle:
				(-Math.sin(seek * 90 * f32(secondaryValue ?? 1 / 3)) * Math.PI) / 450,
			tx: width * 0.01 * value * dx[tick],
			ty: height * 0.01 * value * dy[tick],
		};
	}
	if (kind === "swing-ii") {
		const peak = (Math.PI / 30) * (1 + (secondaryValue ?? 1));
		const aspect =
			width <= height ? (1.5 * height) / width : (2 * width) / height;
		const phase = 1 - 4 * Math.abs((f32(time) % 1) - 0.5);
		return {
			scale: 1 / (Math.cos(peak) + aspect * Math.sin(peak)),
			angle: -peak * phase,
			tx: 0,
			ty: 0,
		};
	}
	const range = secondaryValue ?? (kind === "gentle-zoom" ? 0.5 : 1 / 3);
	const period = f32(0.333);
	const phase = (f32(time) % period) / period;
	const scale =
		kind === "gentle-zoom"
			? f32(1 - 0.4 * range * Math.min(phase, 1 - phase))
			: lensScale({ time, range });
	return { scale, angle: 0, tx: 0, ty: 0 };
}

function staticScales({ kind, width, height, value }: WarpSettings) {
	const cols = Math.ceil(width / 2);
	const rows = Math.ceil(height / 2);
	const scales = new Float32Array(cols * rows);
	const power =
		4.442882061 * Math.fround(Math.fround(0.6 + 0.35 * f32(value)) - 0.5);
	const factor = Math.SQRT1_2 / Math.tan(power * Math.SQRT1_2);
	for (let y = 0; y < rows; y++) {
		const py = (height - 1) / 2 - y;
		for (let x = 0; x < cols; x++) {
			const px = (width - 1) / 2 - x;
			if (kind === "fisheye") {
				const radius = Math.sqrt(px * px + py * py) / Math.max(width, height);
				const r = radius / 2.3;
				const mix = r * r * (3 - 2 * r);
				const multiplier =
					radius > 0 ? (factor * Math.tan(radius * power)) / radius : 1;
				scales[y * cols + x] = multiplier + (1 - multiplier) * mix;
				continue;
			}
			let scale = 1;
			const u = (2 * px) / width;
			const v = (2 * py) / height;
			for (let n = 0; n < 8; n++) {
				const horizontal = Math.max(0, u * scale - 0.1);
				const vertical = Math.max(0, v * scale - 0.1);
				const radius =
					0.1 + Math.sqrt(horizontal * horizontal + vertical * vertical);
				scale *= (2.5 - 1.5 * Math.max(0.5, radius)) ** (value * 0.03);
			}
			scales[y * cols + x] = scale;
		}
	}
	return scales;
}

type WarpOptions = Omit<WarpSettings, "value"> & { value?: number };

// An absent event leaves the initial material uniforms in place. Catalog
// slider defaults are rounded and only apply when a slider event is sent.
const unadjusted: Record<WarpKind, number> = {
	"fisheye": 0.77,
	"wide-angle": 1,
	"gentle-zoom": 1 / 3,
	"lens-zoom": 1 / 3,
	"light-shake": 0.15,
	"tremble": 0.15,
	"ripple": 1 / 3,
	"swing-ii": 0.33,
};

export function createWarp({
	kind,
	width,
	height,
	value = unadjusted[kind],
	secondaryValue,
}: WarpOptions) {
	const options = { kind, width, height, value, secondaryValue };

	const scales =
		kind === "fisheye" || kind === "wide-angle"
			? staticScales(options)
			: undefined;
	const cols = Math.ceil(width / 2);
	const cx = (width - 1) / 2;
	const cy = height * (kind === "swing-ii" ? 0.25 : 0.5) - 0.5;
	const preserveAlpha = !scales && kind !== "swing-ii" && kind !== "ripple";
	return ({ input, output, seconds }: WarpFrame) => {
		const affine =
			!scales && kind !== "ripple"
				? transform({ ...options, seconds })
				: undefined;
		const cosine = affine ? Math.cos(affine.angle) * affine.scale : 1;
		const sine = affine ? Math.sin(affine.angle) * affine.scale : 0;
		const ox = cx + (affine?.tx ?? 0);
		const oy = cy + (affine?.ty ?? 0);
		const rippleTime = Math.min(
			2,
			(f32(seconds) % 100) * (1 + 3 * value) * 0.95
		);
		const region = 0.1 + 0.5 * (secondaryValue ?? 1);
		const rippleRate = ((region + 0.2) * 2) / height;
		for (let y = 0; y < height; y++) {
			const ry = y - cy;
			const row = Math.min(y, height - 1 - y) * cols;
			for (let x = 0; x < width; x++) {
				const rx = x - cx;
				let scale = cosine;
				if (scales) scale = scales[row + Math.min(x, width - 1 - x)];
				else if (kind === "ripple") {
					const radius = Math.sqrt(rx * rx + ry * ry) * rippleRate;
					if (radius < region) {
						const arg = 5 * Math.PI * (rippleTime - radius) - 3;
						scale +=
							0.9 * (region - radius) * (arg === 0 ? 1 : Math.sin(arg) / arg);
					}
				}
				sample({
					input,
					output,
					width,
					height,
					at: (y * width + x) * 4,
					x: ox + rx * scale - ry * sine,
					y: oy + ry * scale + rx * sine,
					preserveAlpha,
				});
			}
		}
		return output;
	};
}

export function renderWarp({
	input,
	output,
	seconds,
	...options
}: WarpOptions & WarpFrame) {
	return createWarp(options)({ input, output, seconds });
}
