import { frameMagnitudes, PLAYER_WINDOW } from "./player-fft.js";
export const PLAYER_EFFECT_ID = "7486100794744327478";
export const PLAYER_RATE = 44_100;
export { PLAYER_WINDOW };
const HOP = 1024;
const HOP_US = Math.trunc((HOP * 1e6) / PLAYER_RATE);
export const BASS_START = 3;
export const BASS_COUNT = 21;
export const PLAYER_BANDS = 47;

export function spectrumEnd({ seconds }: { seconds: number }) {
	if (!Number.isFinite(seconds) || seconds < 0)
		throw new RangeError("Invalid spectrum time.");
	// Native timestamps use integral microseconds. The initial windows are
	// left-padded, advancing their centers by half a hop until fully populated.
	const hops = Math.round(seconds * 1e6) / HOP_US;
	return (
		HOP * (hops < 4 ? Math.max(1, Math.floor(hops * 2)) : Math.floor(hops) + 4)
	);
}

// The player reads bins 65..111. The bass meter uses bins 3..23 with a one-bin weighting offset.
export function spectrumBands({
	samples,
	end,
	bass = false,
}: {
	samples: Float32Array;
	end: number;
	bass?: boolean;
}) {
	return frameMagnitudes({
		samples,
		end,
		first: bass ? BASS_START : 65,
		count: bass ? BASS_COUNT : PLAYER_BANDS,
	});
}
export function smoothSpectrum({
	history,
}: {
	history: readonly Float32Array[];
}) {
	if (
		!history.length ||
		history.length > 4 ||
		history.some((b) => b.length !== PLAYER_BANDS)
	)
		throw new RangeError("Invalid spectrum history.");
	const result = new Float32Array(PLAYER_BANDS);
	for (let i = 0; i < PLAYER_BANDS; i++) {
		let total = 0;
		for (let back = 0; back < 4; back++) {
			const value = history[Math.min(back, history.length - 1)][i];
			if (!Number.isFinite(value) || value < 0)
				throw new RangeError("Invalid spectrum magnitude.");
			total += (4 - back) * Math.min(1, (value * PLAYER_WINDOW) / 400);
		}
		const t = total / 10;
		result[i] = 1.2 * t * t * (3 - 2 * t);
	}
	return result;
}

export function playerAnalyzer({
	read,
}: {
	read: (end: number) => Float32Array;
}) {
	const cache = new Map<number, Float32Array>();
	return ({
		frame,
		frameRate,
		first = 0,
	}: {
		frame: number;
		frameRate: number;
		first?: number;
	}) => {
		const history: Float32Array[] = [];
		for (let back = 0; back < 4 && back <= frame; back++) {
			const end = spectrumEnd({ seconds: (first + frame - back) / frameRate });
			let bands = cache.get(end);
			if (!bands) {
				bands = read(end);
				if (cache.size === 8) cache.delete(cache.keys().next().value as number);
				cache.set(end, bands);
			}
			history.push(bands);
		}
		return smoothSpectrum({ history });
	};
}
