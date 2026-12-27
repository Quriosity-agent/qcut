import { closePortraitMask } from "./matte-closing.js";
import {
	createContourReader,
	contourCorners,
	type MatteContour,
} from "./matte-contours.js";

export function simplifyOutline({ contour }: { contour: MatteContour }) {
	const p = contourCorners(contour);
	const n = p.length / 2 - 1;
	if (n < 3) return [];
	const lead = Math.floor(n * 0.6);
	const limit = (2 + 26.6 / 101) ** 2;
	const result: number[] = [];
	let last = 2 * lead,
		count = 0;
	function distance({ a, b }: { a: number; b: number }) {
		return (p[a] - p[b]) ** 2 + (p[a + 1] - p[b + 1]) ** 2;
	}
	// Preserve the whole controller path on the CPU. The material only has
	// 100 uniform slots, which can draw stray diagonals on crowded frames.
	for (let j = 1; j <= n && result.length < 151 * 2; j++) {
		const current = 2 * ((j + lead) % n);
		if (distance({ a: last, b: current }) <= limit) continue;
		const previous = (current + 2 * n - 2) % (2 * n);
		if (distance({ a: previous, b: current }) > limit * 0.6) {
			// The leading corner can be replaced before any samples have been emitted.
			if (result.length > 0) result.length -= 2;
			result.push(p[previous], p[previous + 1]);
		}
		result.push(p[current], p[current + 1]);
		last = current;
		count++;
	}
	return result.slice(0, count * 2);
}

function writeSpan({
	row,
	start,
	end,
	bytes,
}: {
	row: number;
	start: number;
	end: number;
	bytes: Buffer;
}) {
	let x = start;
	for (; x < end && x & 7; x++) bytes[row + (x >> 3)] |= 1 << (x & 7);
	const stop = end & ~7;
	if (x < stop) {
		bytes.fill(255, row + (x >> 3), row + (stop >> 3));
		x = stop;
	}
	for (; x < end; x++) bytes[row + (x >> 3)] |= 1 << (x & 7);
}

export function polygonMask({
	width,
	height,
	maskWidth,
	maskHeight,
}: {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
}) {
	if (
		![width, height].every(
			(n) => Number.isSafeInteger(n) && n > 0 && n <= 16384
		) ||
		width * height > 4096 * 4096
	)
		throw new RangeError("Invalid polygon target.");
	const grid = { width: maskWidth, height: maskHeight };
	const trace = createContourReader({ ...grid, portraitBorder: 0 });
	const close = closePortraitMask({ ...grid, radius: 5 });
	// Store one bit per pixel so a full-HD outline needs only one small streamed texture.
	const texture = { width: Math.ceil(width / 32), height, stream: true };
	const pitch = texture.width * 4;
	const bytes = Buffer.alloc(height * pitch);
	const spans = Array.from({ length: height }, () => [] as number[]);
	const scaleY = height / maskHeight;
	function draw({ points }: { points: number[] }) {
		if (points.length < 6) return;
		let top = height,
			bottom = 0;
		for (let j = 0; j < points.length; j += 2) {
			const k = (j + 2) % points.length;
			const x = points[j],
				y = points[j + 1];
			const dx = points[k] - x,
				dy = points[k + 1] - y;
			if (!dy) continue;
			const start = Math.max(0, Math.floor(Math.min(y, y + dy) * scaleY + 0.5));
			const stop = Math.min(
				height,
				Math.floor(Math.max(y, y + dy) * scaleY + 0.5)
			);
			top = Math.min(top, start);
			bottom = Math.max(bottom, stop);
			for (let line = start; line < stop; line++) {
				// Keep exact half-pixel ties until the final division.
				const offset = (line * 2 + 1) * maskHeight - 2 * height * y;
				const rise = 2 * height * dy;
				const intersection =
					((x * rise + dx * offset) * width) / (rise * maskWidth);
				spans[line].push(
					Math.max(0, Math.min(width, Math.ceil(intersection - 0.5)))
				);
			}
		}
		for (let line = top; line < bottom; line++) {
			const cuts = spans[line];
			cuts.sort((a, b) => a - b);
			const row = (height - line - 1) * pitch;
			for (let j = 1; j < cuts.length; j += 2)
				writeSpan({ row, start: cuts[j - 1], end: cuts[j], bytes });
			cuts.length = 0;
		}
	}
	return {
		texture,
		bytes,
		update({ mask }: { mask: Uint8Array }) {
			bytes.fill(0);
			const paths = trace({ bytes: close({ bytes: mask }) });
			for (const contour of paths.slice(0, 5))
				draw({ points: simplifyOutline({ contour }) });
			return paths.length > 0;
		},
	};
}

export const expandPolygon = `
 uniform sampler2D packedMask;
 void main(){
  ivec2 pos=ivec2(gl_FragCoord.xy);
  vec4 texel=texelFetch(packedMask,ivec2(pos.x/32,pos.y),0);
  int channel=(pos.x/8)%4;
  int value=int(texel[channel]*255.+.5);
  pixel=vec4(float((value>>(pos.x%8))&1));
 }`;
