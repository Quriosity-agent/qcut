import {
	landmarkSampler,
	landmarkSize,
	validVisionSize,
} from "./landmark-frame.js";
import { createContourReader, type MatteContour } from "./matte-contours.js";

export const kiraSurface = { width: 128, height: 64, stream: true };
const capacity = (kiraSurface.width * kiraSurface.height) / 2;
const highlights = [
	[180, 255],
	[124, 141],
	[137, 167],
];
const stepped = [
	[100, 150],
	[150, 200],
	[200, 255],
];

interface Spot {
	x: number;
	y: number;
	area: number;
}

// The detector measures enclosed polygon area, even for thin rings and bridges.
function centroid({ points }: MatteContour): Spot | undefined {
	let twice = 0;
	let sumX = 0;
	let sumY = 0;
	for (let i = 0, j = points.length - 2; i < points.length; i += 2) {
		const cross = points[j] * points[i + 1] - points[i] * points[j + 1];
		twice += cross;
		sumX += (points[j] + points[i]) * cross;
		sumY += (points[j + 1] + points[i + 1]) * cross;
		j = i;
	}
	const area = Math.abs(twice) / 2;
	if (!area || area > 2500) return;
	const x = Math.floor(sumX / (3 * twice));
	const y = Math.floor(sumY / (3 * twice));
	if (x > 0 && y > 0) return { x, y, area };
}

function pair({
	bytes,
	i,
	value,
}: {
	bytes: Buffer;
	i: number;
	value: number;
}) {
	const scaled = Math.fround(Math.fround(value) * 255);
	bytes[i] = scaled;
	bytes[i + 1] = Math.fround((scaled - bytes[i]) * 255);
}

export function openKiraPoints({
	width,
	height,
	pattern = "highlights",
}: {
	width: number;
	height: number;

	pattern?: "highlights" | "fish" | "angel";
}) {
	if (!validVisionSize({ width, height }))
		throw new RangeError("Invalid sparkle detector dimensions.");
	const frame = { width, height, lumi: true };
	const grid = landmarkSize(frame);
	const resize = landmarkSampler({ ...frame, allowLarge: true });
	const gray = new Uint8Array(grid.width * grid.height);
	const mask = new Uint8Array(gray.length);
	const trace = createContourReader({ ...grid, kira: true });
	const bytes = Buffer.alloc(capacity * 8);
	const bands = pattern === "highlights" ? highlights : stepped;
	const quota = { highlights: 1, fish: 0.8, angel: 0.5 }[pattern];
	return ({ input }: { input: Uint8Array }) => {
		if (input.length !== width * height * 4)
			throw new RangeError("Invalid sparkle detector frame.");
		const pixels = resize?.({ input }) ?? input;
		for (let j = 0; j < gray.length; j++) {
			const i = j * 4;
			gray[j] =
				(77 * pixels[i] + 150 * pixels[i + 1] + 29 * pixels[i + 2]) >> 8;
		}
		let count = 0;
		bytes.fill(0);
		for (const [low, high] of bands) {
			for (let i = 0; i < gray.length; i++)
				mask[i] = Number(gray[i] >= low && gray[i] <= high);
			const group: Spot[] = [];
			for (const outline of trace({ bytes: mask })) {
				const spot = centroid(outline);
				if (spot) group.push(spot);
			}
			group.sort((a, b) => b.area - a.area);
			const limit = Math.min(
				capacity - count,
				Math.floor(group.length * quota)
			);
			for (let n = 0; n < limit; n++) {
				const { x, y, area } = group[n];
				const i = count * 8;
				pair({ bytes, i, value: x / grid.width });
				pair({ bytes, i: i + 2, value: 1 - y / grid.height });
				pair({ bytes, i: i + 4, value: (area + 1) / 65025 });
				bytes[i + 6] = 255;
				bytes[i + 7] = pattern === "angel" ? 0 : 255;
				count++;
			}
			if (count === capacity) break;
		}
		return { bytes, count };
	};
}
