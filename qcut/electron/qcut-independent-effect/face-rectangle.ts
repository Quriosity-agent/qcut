import type { FacePropSample } from "./face-prop-transform.js";
import { landmarkSize } from "./landmark-frame.js";

export function landmarkRectangle({
	sample,
	width,
	height,
	compact,
	multiFace = true,
}: {
	sample: FacePropSample;
	width: number;
	height: number;
	compact: boolean;
	multiFace?: boolean;
}) {
	const size = landmarkSize({ width, height, lumi: !compact, multiFace });
	let l = Infinity,
		r = -Infinity,
		t = Infinity,
		b = -Infinity;
	for (const point of sample.points) {
		const x = Math.max(0, Math.fround((point.x * size.width) / width));
		const y = Math.max(0, Math.fround((point.y * size.height) / height));
		l = Math.min(l, x);
		r = Math.max(r, x);
		t = Math.min(t, y);
		b = Math.max(b, y);
	}
	if (!Number.isFinite(l + r + t + b))
		throw new Error("Empty or invalid landmark rectangle.");
	// Truncate in the top-left detector plane before converting to bottom-left UV.
	const w = Math.trunc(Math.fround(r - l));
	const h = Math.trunc(Math.fround(b - t));
	return {
		x: Math.fround(Math.trunc(l) / size.width),
		y: Math.fround((size.height - Math.trunc(t) - h) / size.height),
		width: Math.fround(w / size.width),
		height: Math.fround(h / size.height),
	};
}
