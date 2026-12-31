/** Zero-based, half-open frame ranges. Keep bounded evidence even on a damaged long file. */
interface Span {
	firstFrame: number;
	endFrame: number;
}
const MAX_EXAMPLES = 24;
const BLACK_LEVEL = 12;
const MIN_BAND_FRACTION = 0.05;

function spans({ minimumFrames = 1 }: { minimumFrames?: number } = {}) {
	let start = -1;
	let count = 0;
	let frames = 0;
	const examples: Span[] = [];
	function add({ frame, hit }: { frame: number; hit: boolean }) {
		if (hit) {
			if (start < 0) start = frame;
			return;
		}
		if (start < 0) return;
		if (frame - start >= minimumFrames) {
			count++;
			frames += frame - start;
			if (examples.length < MAX_EXAMPLES)
				examples.push({ firstFrame: start, endFrame: frame });
		}
		start = -1;
	}
	return {
		add,
		finish({ frame }: { frame: number }) {
			add({ frame, hit: false });
			return { count, frames, examples };
		},
	};
}

function blackDepth({
	lit,
	fromEnd,
	across,
}: {
	lit: Uint32Array;
	fromEnd: boolean;
	across: number;
}) {
	let depth = 0;
	const tolerance = Math.floor(across * 0.01);
	while (
		depth < lit.length &&
		lit[fromEnd ? lit.length - 1 - depth : depth] <= tolerance
	)
		depth++;
	// A black bar ends in a straight boundary. Night skies often brighten gradually.
	for (let d = depth; d < Math.min(depth + 3, lit.length); d++) {
		if (lit[fromEnd ? lit.length - 1 - d : d] >= across * 0.4) return depth;
	}
	return 0;
}

/** Each frame is a small, full-range grayscale proxy from the same decode pass. */
export function pictureAudit({
	width,
	height,
	fps,
}: {
	width: number;
	height: number;
	fps: number;
}) {
	const size = width * height;
	const rows = new Uint32Array(height);
	const columns = new Uint32Array(width);
	const black = spans();
	const stationary = spans({
		minimumFrames: Math.max(2, Math.ceil(fps * 0.5)),
	});
	const bands = {
		top: spans(),
		bottom: spans(),
		left: spans(),
		right: spans(),
	};
	const maximumDepth = { top: 0, bottom: 0, left: 0, right: 0 };
	const previous = Buffer.alloc(size);
	let decodedFrames = 0;
	let buffered = 0;
	const pixels = Buffer.alloc(size);
	function analyze() {
		rows.fill(0);
		columns.fill(0);
		let bright = 0;
		let difference = 0;
		for (let i = 0; i < size; i++) {
			if (pixels[i] > BLACK_LEVEL) {
				rows[Math.floor(i / width)]++;
				columns[i % width]++;
				bright++;
			}
			difference += Math.abs(pixels[i] - previous[i]);
		}
		const frame = decodedFrames++;
		const dark = bright <= size * 0.005;
		black.add({ frame, hit: dark });
		if (frame > 0)
			stationary.add({
				frame: frame - 1,
				hit: !dark && difference / size <= 0.25,
			});
		pixels.copy(previous);
		for (const side of ["top", "bottom", "left", "right"] as const) {
			const vertical = side === "top" || side === "bottom";
			const length = vertical ? height : width;
			const depth = dark
				? 0
				: blackDepth({
						lit: vertical ? rows : columns,
						fromEnd: side === "bottom" || side === "right",
						across: vertical ? width : height,
					});
			const hit = depth >= Math.max(2, Math.ceil(length * MIN_BAND_FRACTION));
			bands[side].add({ frame, hit });
			if (hit)
				maximumDepth[side] = Math.max(maximumDepth[side], depth / length);
		}
	}
	return {
		write({ chunk }: { chunk: Buffer }) {
			let offset = 0;
			while (offset < chunk.length) {
				const length = Math.min(size - buffered, chunk.length - offset);
				chunk.copy(pixels, buffered, offset, offset + length);
				buffered += length;
				offset += length;
				if (buffered === size) {
					analyze();
					buffered = 0;
				}
			}
		},
		finish() {
			if (!decodedFrames || buffered)
				throw new Error("Incomplete video decode during picture verification");
			const end = { frame: decodedFrames };
			const steady = stationary.finish({ frame: decodedFrames - 1 });
			return {
				decodedFrames,
				proxy: { width, height },
				black: black.finish(end),
				bands: {
					top: bands.top.finish(end),
					bottom: bands.bottom.finish(end),
					left: bands.left.finish(end),
					right: bands.right.finish(end),
				},
				maximumBandFraction: maximumDepth,
				stationary: {
					...steady,
					frames: steady.frames + steady.count,
					examples: steady.examples.map(({ firstFrame, endFrame }) => ({
						firstFrame,
						endFrame: endFrame + 1,
					})),
				},
			};
		},
	};
}
