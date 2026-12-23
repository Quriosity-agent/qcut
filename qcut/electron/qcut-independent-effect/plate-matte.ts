export type PlateMatte = "maximum" | "soft-mean";

function axis({ size, distance }: { size: number; distance: number }) {
	const lo = new Uint32Array(size);
	const hi = new Uint32Array(size);
	const fraction = new Float32Array(size);
	for (let i = 0; i < size; i++) {
		const t = Math.max(0, Math.min(size - 1, i + distance));
		lo[i] = Math.floor(t);
		hi[i] = Math.min(size - 1, lo[i] + 1);
		fraction[i] = t - lo[i];
	}
	return { lo, hi, fraction };
}

function soften({
	frame,
	width,
	height,
}: {
	frame: Uint8Array;
	width: number;
	height: number;
}) {
	// Sobel taps refer to a 720-pixel short edge, even at preview resolution.
	const distance = Math.round((Math.min(width, height) * 256) / 720) / 256;
	const left = axis({ size: width, distance: -distance }),
		right = axis({ size: width, distance });
	const top = axis({ size: height, distance: -distance }),
		bottom = axis({ size: height, distance });
	const alpha = Uint8Array.from(
		{ length: width * height },
		(_, i) => frame[i * 4 + 3]
	);
	const sample = ({
		x0,
		x1,
		y0,
		y1,
		u,
		v,
	}: {
		x0: number;
		x1: number;
		y0: number;
		y1: number;
		u: number;
		v: number;
	}) => {
		const a = alpha[y0 + x0] * (1 - u) + alpha[y0 + x1] * u;
		const b = alpha[y1 + x0] * (1 - u) + alpha[y1 + x1] * u;
		return Math.round((a * (1 - v) + b * v) * 16) / 16;
	};
	for (let y = 0; y < height; y++) {
		const y0 = top.lo[y] * width,
			y1 = top.hi[y] * width,
			v = top.fraction[y],
			b0 = bottom.lo[y] * width,
			b1 = bottom.hi[y] * width,
			t = bottom.fraction[y],
			row = y * width;
		for (let x = 0; x < width; x++) {
			const offset = (row + x) * 4;
			if (!frame[offset + 3] || frame[offset + 3] >= 128) continue;
			const x0 = left.lo[x],
				x1 = left.hi[x],
				u = left.fraction[x],
				r0 = right.lo[x],
				r1 = right.hi[x],
				w = right.fraction[x];
			const nw = sample({ x0, x1, y0, y1, u, v });
			const n = sample({ x0: x, x1: x, y0, y1, u: 0, v });
			const ne = sample({ x0: r0, x1: r1, y0, y1, u: w, v });
			const east = sample({ x0: r0, x1: r1, y0: row, y1: row, u: w, v: 0 });
			const west = sample({ x0, x1, y0: row, y1: row, u, v: 0 });
			const sw = sample({ x0, x1, y0: b0, y1: b1, u, v: t });
			const s = sample({ x0: x, x1: x, y0: b0, y1: b1, u: 0, v: t });
			const se = sample({ x0: r0, x1: r1, y0: b0, y1: b1, u: w, v: t });
			const dx = ne + 2 * east + se - nw - 2 * west - sw,
				dy = sw + 2 * s + se - nw - 2 * n - ne;
			if (dx * dx + dy * dy > 0.9 * 255 * 255) {
				const level =
					(frame[offset] + frame[offset + 1] + frame[offset + 2]) / (3 * 255);
				frame[offset + 3] = Math.min(
					frame[offset + 3],
					Math.round(255 * level * level * (3 - 2 * level))
				);
			}
		}
	}
}
export function applyPlateMatte({
	frame,
	width,
	height,
	matte,
}: {
	frame: Uint8Array;
	width: number;
	height: number;
	matte: PlateMatte;
}) {
	for (let i = 0; i < frame.length; i += 4) {
		const r = frame[i],
			g = frame[i + 1],
			b = frame[i + 2];
		frame[i + 3] =
			matte === "maximum" ? Math.max(r, g, b) : Math.round((r + g + b) / 3);
	}
	if (matte === "soft-mean") soften({ frame, width, height });
}
