import { createCanvas, loadImage } from "@napi-rs/canvas";

const frames = 89;
const duration = 2.96666666666667;
const side = 900;
export const STEAM_PATHS = Array.from(
	{ length: frames },
	(_, index) => `seq/yanwu/yanwu_${String(index).padStart(2, "0")}.png`
);

function phase({ t }: { t: number }) {
	const u = 1 - t;
	return 3 * 0.1667 * t * u * u + 3 * 0.8333 * t * t * u + t ** 3;
}

export function steamFrameIndex({
	timestampSeconds,
}: {
	timestampSeconds: number;
}) {
	if (!Number.isFinite(timestampSeconds) || timestampSeconds < 0)
		throw new Error("Invalid steam timestamp.");
	const position = (timestampSeconds % (duration - 0.00001)) / duration;
	// Both axes use the same curve, but the native solver stops at a 0.001 interval.
	// Simplifying to linear time advances the loop by one frame at 2.95 seconds.
	let start = 0;
	let end = 1;
	while (end - start >= 0.001) {
		const t = (start + end) / 2;
		if (phase({ t }) > position) end = t;
		else start = t;
	}
	const seconds = phase({ t: (start + end) / 2 }) * duration;
	return Math.floor(seconds * 30 + 0.5) % frames;
}

export function createSteamDecoder({
	sequence,
}: {
	sequence: readonly Buffer[];
}) {
	if (sequence.length !== frames) throw new Error("Incomplete steam sequence.");
	const canvas = createCanvas(side, side);
	const context = canvas.getContext("2d");
	let current = -1;
	return async ({ timestampSeconds }: { timestampSeconds: number }) => {
		const index = steamFrameIndex({ timestampSeconds });
		if (index !== current) {
			const image = await loadImage(sequence[index]);
			if (image.width !== side || image.height !== side)
				throw new Error("Invalid steam frame dimensions.");
			context.clearRect(0, 0, side, side);
			context.drawImage(image, 0, 0);
			current = index;
		}
		// Raw canvas data keeps the premultiplication required before bilinear sampling.
		return canvas.data();
	};
}
