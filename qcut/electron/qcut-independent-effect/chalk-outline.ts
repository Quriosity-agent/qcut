import { createContourReader, type MatteContour } from "./matte-contours.js";

// Combined footprint of an even 8×8 ellipse and 4×4 cross. Both anchors
// round toward the lower right, so a centered symmetric disk shifts the ink.
const left = [-3, -4, -4, -4, -4, -4, -4, -4, -3, -3, 0];
const right = [3, 5, 5, 6, 6, 6, 5, 5, 3, 3, 0];
// Six pixels cover dilation. The material rounds coordinates on the original 28px border.
const margin = 6;
const inset = 28 - margin;

function axis({
	length,
	vertical = false,
}: {
	length: number;
	vertical?: boolean;
}) {
	const size = (length * 21) / 16;
	const first = new Uint16Array(size);
	const second = new Uint16Array(size);
	const weight = new Uint16Array(size);
	for (let i = 0; i < size; i++) {
		// Vertical sampling clamps the row indices independently. At the top edge
		// both taps select row zero, but each product still truncates separately.
		const source = ((i + 0.5) * 16) / 21 - 0.5;
		const src = vertical ? source : Math.max(0, source);
		const index = Math.floor(src);
		first[i] = Math.max(0, index);
		second[i] = Math.min(length - 1, index + 1);
		weight[i] = Math.round((src - index) * 2048);
	}
	return { size, first, second, weight };
}

export function createChalkReader({
	maskWidth,
	maskHeight,
}: {
	maskWidth: number;
	maskHeight: number;
}) {
	if (
		Math.min(maskWidth, maskHeight) !== 128 ||
		Math.max(maskWidth, maskHeight) > 256 ||
		maskWidth % 16 !== 0 ||
		maskHeight % 16 !== 0
	)
		throw new RangeError("Invalid chalk mask dimensions.");
	const x = axis({ length: maskWidth });
	const y = axis({ length: maskHeight, vertical: true });
	const width = x.size + 2 * margin;
	const height = y.size + 2 * margin;
	const reader = createContourReader({ width, height });
	const bytes = new Uint8Array(width * height);
	const temp = new Uint16Array(x.size * maskHeight);
	return {
		width,
		height,
		read({ mask }: { mask: Uint8Array }) {
			if (mask.length !== maskWidth * maskHeight)
				throw new RangeError("Invalid chalk mask.");
			bytes.fill(0);
			for (let j = 0; j < maskHeight; j++) {
				const row = j * maskWidth;
				for (let i = 0; i < x.size; i++) {
					const a = mask[row + x.first[i]],
						b = mask[row + x.second[i]];
					temp[j * x.size + i] = (a * 2048 + (b - a) * x.weight[i]) >>> 4;
				}
			}
			for (let j = 0; j < y.size; j++) {
				const a = y.first[j] * x.size;
				const b = y.second[j] * x.size;
				const base = (j + margin - 4) * width + margin;
				let start = -1;
				for (let i = 0; i <= x.size; i++) {
					// Each vertical contribution truncates separately before the last two-bit rounding.
					if (
						i < x.size &&
						((temp[a + i] * (2048 - y.weight[j])) >>> 16) +
							((temp[b + i] * y.weight[j]) >>> 16) >=
							2
					) {
						if (start < 0) start = i;
						continue;
					}
					if (start < 0) continue;
					for (let row = 0; row < left.length; row++) {
						const off = base + row * width;
						bytes.fill(1, off + start + left[row], off + i + right[row]);
					}
					start = -1;
				}
			}
			return reader({ bytes });
		},
	};
}

const widths = [
	[1, 85, 174, 500, 600],
	[175, 238, 299, 200, 200],
	[300, 350, 399, 200, 200],
	[400, 500, 599, 300, 300],
	[600, 640, 692, 300, 300],
	[700, 740, 780, 300, 300],
	[800, 840, 880, 300, 300],
];

function inkWidth({ position }: { position: number }) {
	for (const [first, peak, end, rise, fall] of widths) {
		if (position > first && position < end)
			return (
				1.4 +
				3 *
					(position <= peak
						? (position - first) / rise
						: (end - position) / fall)
			);
	}
	return 1.5;
}

export function chalkPositions({
	contours,
	width,
	height,
	slots,
	size,
}: {
	contours: readonly MatteContour[];
	width: number;
	height: number;
	size: number;
	slots: Float32Array;
}) {
	let count = 0;
	let length = 0;
	const step = 1.8;
	for (const { points } of contours) {
		length = points.length / 2 - 1;
		if (length <= 0) continue;
		const head = length * 1.6;
		let x = 0,
			y = 0;
		for (let j = -3; j <= 3; j++) {
			const index =
				Math.trunc(
					(((Math.floor(head) + j * step) % length) + length) % length
				) * 2;
			x += points[index];
			y += points[index + 1];
		}
		for (let i = 1; i <= length && (count + 1) * 5 <= slots.length; i += step) {
			const front =
				(((Math.floor(head - (i + 3 * step)) % length) + length) % length) * 2;
			const back = (Math.floor(head - (i - 4 * step)) % length) * 2;
			x += points[front] - points[back];
			y += points[front + 1] - points[back + 1];
			const at = count * 5;
			const cx =
				(Math.fround(x / 7 + inset + 0.5) * 2 - (width + 2 * inset)) /
				(width - 2 * margin);
			const cy =
				(height + 2 * inset - Math.fround(y / 7 + inset + 0.5) * 2) /
				(height - 2 * margin);
			const scale = inkWidth({ position: i });
			// Rounding a center first can move an antialiased corner past a grain texel.
			const half = 0.5 * scale * size;
			slots[at] = cx - half;
			slots[at + 1] = cy - half;
			slots[at + 2] = scale;
			slots[at + 3] = cx + half;
			slots[at + 4] = cy + half;
			count++;
		}
	}
	return { count, length };
}
