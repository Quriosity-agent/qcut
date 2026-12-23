interface FrameSize {
	width: number;
	height: number;
}

function darkEdgeMask({ width, height }: FrameSize) {
	const short = Math.min(width, height);
	const ratio = short / Math.max(width, height);
	const corner = 0.96 - 0.7 * ratio;
	const rounding = 0.2 * corner;
	const inset = Math.max(rounding - (1 - ratio), 0);
	const taper = inset > 0 ? inset / (corner - (1 - ratio)) : 0;
	const shift = taper * (-0.09 * ratio - 0.23);
	const stretch = Math.min(0.2 / Math.max(1 - ratio, 1e-5), 1);
	const feather = 0.5 * (1 + taper * (0.1 / Math.sqrt(ratio) - 1));
	const pivot = 0.5 - 0.17 * feather ** 2;
	const power = 1 / (0.38 * feather + 0.01);
	const axis = ({ size, amount }: { size: number; amount: number }) =>
		Float32Array.from(
			{ length: size },
			(_, i) =>
				Math.abs((i + 0.5) / size - 0.5) * (1 + stretch * (size / short - 1)) -
				(0.5 * amount) / ratio +
				shift
		);
	const horizontal = axis({
		size: width,
		amount: width >= height ? rounding : inset,
	});
	const vertical = axis({
		size: height,
		amount: width >= height ? inset : rounding,
	});
	const mask = new Float32Array(width * height);
	// The bat overlay darkens its input with a rounded rectangle before compositing.
	for (let y = 0; y < height; y++) {
		const v = vertical[y];
		for (let x = 0; x < width; x++) {
			const u = horizontal[x];
			const radius =
				Math.hypot(Math.max(0, u), Math.max(0, v)) +
				Math.min(Math.max(u, v), 0) -
				shift;
			const d = Math.min(1, Math.max(0, radius * Math.SQRT2));
			const falloff =
				d < pivot
					? pivot * (d / pivot) ** power
					: 1 - (1 - pivot) * ((1 - d) / (1 - pivot)) ** power;
			mask[y * width + x] = 1 - 0.703888875 * falloff;
		}
	}
	return mask;
}

function pulse({ seconds, speed }: { seconds: number; speed: number }) {
	const frame = (((Math.round(seconds * 1e6) / 1e6) * speed) % 3) * 30;
	const distance = Math.min(
		...[33, 43, 47, 55, 74].map((peak) => Math.abs(frame - peak))
	);
	return 0.2 * Math.max(0, 1 - distance);
}

export function createPlateBackdrop({
	kind,
	width,
	height,
	speed,
}: FrameSize & { kind: string; speed: number }) {
	const mask = kind === "bat-flight" ? darkEdgeMask({ width, height }) : null;
	return ({ input, seconds }: { input: Uint8Array; seconds: number }) => {
		const flash = kind === "lucky-draw" ? pulse({ seconds, speed }) : 0;
		if (!mask && !flash) return input;
		const out = new Uint8ClampedArray(input);
		for (let p = 0; p < out.length; p += 4) {
			for (let c = p; c < p + 3; c++) {
				out[c] = mask ? out[c] * mask[p >> 2] : out[c] + (255 - out[c]) * flash;
			}
		}
		return new Uint8Array(out.buffer);
	};
}

const FLAG_WIPES = [
	{ progress: 0.39, rotation: -92, feather: 0.18 },
	{ progress: 0.36, rotation: -6, feather: 0.21 },
	{ progress: 0.27, rotation: 25, feather: 0.08 },
];
export function wipeFlag({
	frame,
	width,
	height,
}: FrameSize & { frame: Uint8Array }) {
	const out = new Uint8ClampedArray(
		frame.buffer,
		frame.byteOffset,
		frame.byteLength
	);
	// Quantize each premultiplied pass before the next feathered wipe.
	for (const { progress, rotation, feather } of FLAG_WIPES) {
		const angle = (rotation * Math.PI) / 180;
		const stepX = Math.sin(angle) / width,
			stepY = Math.cos(angle) / height;
		const offset = 1 - 2 * progress + feather;
		for (let y = 0; y < height; y++) {
			const intercept = (height / 2 - y - 0.5) * stepY + offset;
			for (let x = 0; x < width; x++) {
				const position = (x + 0.5 - width / 2) * stepX + intercept;
				const t = Math.min(1, Math.max(0, position / (2 * feather)));
				if (t === 1) continue;
				const alpha = t * t * (3 - 2 * t);
				const p = (y * width + x) * 4;
				for (let c = p; c < p + 4; c++) out[c] *= alpha;
			}
		}
	}
}
