import type { CubeFace } from "./cube-projection.js";

/** Premultiplied RGBA8 in top-left row order. */
export interface CubeTexture {
	width: number;
	height: number;
	rgba: Uint8Array;
}

function assertTexture({ texture }: { texture: CubeTexture }) {
	const { width, height, rgba } = texture;
	if (
		!(rgba instanceof Uint8Array) ||
		!Number.isSafeInteger(width) ||
		!Number.isSafeInteger(height) ||
		width <= 0 ||
		height <= 0 ||
		width * height * 4 !== rgba.length
	)
		throw new RangeError("Invalid RGBA texture");
}

interface PanelPass {
	face: CubeFace;
	target: CubeTexture;
	source: CubeTexture;
	fit?: boolean;
}

function paintPanel({ face, target, source, fit = false }: PanelPass) {
	const [tl, tr, br, bl] = face.corners;
	const { width, height, rgba } = target;
	const top = tl.y * height;
	const bottom = bl.y * height;
	const low = Math.max(0, Math.ceil(Math.min(top, bottom) - 0.5));
	const high = Math.min(height, Math.ceil(Math.max(top, bottom) - 0.5));
	const scale = fit
		? Math.min(width / source.width, height / source.height)
		: 1;
	const sw = source.width;
	const sh = source.height;
	const pixels = source.rgba;
	for (let y = low; y < high; y++) {
		const t = (y + 0.5 - top) / (bottom - top);
		// X rotation keeps depth constant along each scanline.
		const v = (t * tl.depth) / ((1 - t) * bl.depth + t * tl.depth);
		const sy = fit ? ((v - 0.5) * height) / scale + sh * 0.5 : v * sh;
		if (sy < 0 || sy >= sh) continue;
		const fy = Math.max(0, sy - 0.5);
		const row = Math.floor(fy);
		const dy = fy - row;
		const y0 = sw * row,
			y1 = sw * Math.min(row + 1, sh - 1);
		const left = width * (tl.x + (bl.x - tl.x) * t);
		const right = width * (tr.x + (br.x - tr.x) * t);
		const mid = (left + right) * 0.5;
		const span = fit ? ((right - left) * sw * scale) / width : right - left;
		const start = Math.max(0, Math.ceil(mid - span * 0.5 - 0.5));
		const end = Math.min(width, Math.ceil(mid + span * 0.5 - 0.5));
		for (let x = start; x < end; x++) {
			const fx = Math.max(0, ((x + 0.5 - mid) / span + 0.5) * sw - 0.5);
			const col = Math.floor(fx);
			const dx = fx - col;
			const next = Math.min(col + 1, sw - 1);
			const p00 = (y0 + col) * 4,
				p01 = (y0 + next) * 4,
				p10 = (y1 + col) * 4,
				p11 = (y1 + next) * 4;
			const i = (y * width + x) * 4;
			const alpha =
				(pixels[p00 + 3] * (1 - dx) + pixels[p01 + 3] * dx) * (1 - dy) +
				(pixels[p10 + 3] * (1 - dx) + pixels[p11 + 3] * dx) * dy;
			if (alpha === 0) continue;
			const keep = 1 - alpha / 255;
			for (let k = 0; k < 4; k++) {
				const a = pixels[p00 + k] * (1 - dx) + pixels[p01 + k] * dx;
				const b = pixels[p10 + k] * (1 - dx) + pixels[p11 + k] * dx;
				rgba[i + k] = Math.min(
					255,
					Math.round(a * (1 - dy) + b * dy + keep * rgba[i + k])
				);
			}
		}
	}
}

const rectangle: CubeFace = {
	depth: 1,
	slot: 0,
	corners: [
		{ x: 0, y: 0, depth: 1 },
		{ x: 1, y: 0, depth: 1 },
		{ x: 1, y: 1, depth: 1 },
		{ x: 0, y: 1, depth: 1 },
	],
};
function surface({ width, height }: { width: number; height: number }) {
	return { width, height, rgba: new Uint8Array(width * height * 4) };
}

export function compositeCube({
	background,
	slots,
	faces,
}: {
	background: CubeTexture;
	slots: readonly CubeTexture[];
	faces: readonly CubeFace[];
}) {
	assertTexture({ texture: background });
	if (
		slots.length !== 4 ||
		faces.length !== 4 ||
		new Set(faces.map((face) => face.slot)).size !== 4
	)
		throw new Error("Four cube inputs required");
	// The intermediate image fixes projection sampling even when the output is smaller.
	const height = 720;
	const width = Math.round((height * background.width) / background.height);
	if (width < 1 || width > 8192)
		throw new RangeError("Unsupported composition aspect ratio");
	const target = surface({ width, height });
	const fitted = surface({ width, height });
	for (const face of [...faces].sort((a, b) => b.depth - a.depth)) {
		if (
			face.corners.some(
				(c) =>
					!Number.isFinite(c.x) ||
					!Number.isFinite(c.y) ||
					!Number.isFinite(c.depth) ||
					c.depth <= 0
			)
		)
			throw new Error("Invalid projection");
		const source = slots[face.slot];
		if (!Number.isInteger(face.slot) || !source)
			throw new Error("Missing cube input");
		assertTexture({ texture: source });
		fitted.rgba.fill(0);
		paintPanel({ source, target: fitted, face: rectangle, fit: true });
		paintPanel({ source: fitted, target, face });
	}
	const output = { ...background, rgba: new Uint8Array(background.rgba) };
	paintPanel({ source: target, target: output, face: rectangle });
	return output.rgba;
}
