import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";

function maskExtent({ width, height, bytes }: SkinMaskFrame) {
	let left = width,
		top = height,
		right = -1,
		bottom = -1;
	for (let row = 0; row < height; row++) {
		const first = row * width;
		let x = 0;
		while (x < width && !bytes[first + x]) x++;
		if (x === width) continue;
		left = Math.min(left, x);
		top = Math.min(top, row);
		bottom = row;
		let last = width - 1;
		while (last > x && !bytes[first + last]) last--;
		right = Math.max(right, last);
	}
	return right < 0 ? null : { left, top, right: right + 1, bottom: bottom + 1 };
}

export function silhouetteBounds(mask: SkinMaskFrame & { margin?: 0 | 1 }) {
	const { width, height, bytes, orientation, subjectBounds } = mask;
	if (
		orientation !== "top-left" ||
		width <= 0 ||
		height <= 0 ||
		bytes.length !== width * height
	)
		throw new Error("Invalid portrait silhouette.");
	const extent = subjectBounds === undefined ? maskExtent(mask) : subjectBounds;
	if (!extent) return null;
	// The 3x3 coverage kernel reaches beyond the binary contour, even when edge alpha rounds to zero.
	const margin = subjectBounds === undefined ? (mask.margin ?? 1) : 1;
	const left = Math.max(0, extent.left - margin);
	const top = Math.max(0, extent.top - margin);
	const right = Math.min(width, extent.right + margin);
	const bottom = Math.min(height, extent.bottom + margin);
	return {
		x: Math.fround(left / width),
		y: Math.fround(bottom / height),
		width: Math.fround((right - left) / width),
		height: Math.fround((top - bottom) / height),
	};
}

type Silhouette = NonNullable<ReturnType<typeof silhouetteBounds>>;

export function trackedSilhouette() {
	let pass = 0,
		missing = 0,
		small = true;
	let previous: Silhouette | undefined;
	return function update({ rect }: { rect: Silhouette | null }) {
		pass++;
		if (rect) {
			missing = 0;
			const start = previous;
			const mix = (key: keyof Silhouette) =>
				start && !small ? start[key] * 0.99 + rect[key] * 0.01 : rect[key];
			previous = {
				x: mix("x"),
				y: mix("y"),
				width: mix("width"),
				height: mix("height"),
			};
			small = Math.abs(rect.width * rect.height) < 0.1;
		} else missing++;
		if (!previous || small || (!rect && (pass < 5 || missing >= 4)))
			return null;
		return previous;
	};
}
