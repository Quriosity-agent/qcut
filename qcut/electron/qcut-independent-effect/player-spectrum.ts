export const PLAYER_EFFECT_ID = "7486100794744327478";
export const PLAYER_RATE = 44_100;
export const PLAYER_WINDOW = 8192;
const HOP = 1024;
const HOP_US = Math.trunc((HOP * 1e6) / PLAYER_RATE);
const START = 65;
export const PLAYER_BANDS = 47;
const MASK = PLAYER_WINDOW - 1;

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

let waves: Float64Array | undefined;
function cosineTable() {
	if (!waves)
		waves = Float64Array.from({ length: PLAYER_WINDOW }, (_, index) =>
			Math.cos((2 * Math.PI * index) / PLAYER_WINDOW)
		);
	return waves;
}

// Only bins 65..111 (350–600 Hz) reach the player. Evaluate those terms
// directly so a seek doesn't need the rest of the FFT or an audio context.
export function spectrumBands({
	samples,
	end,
}: {
	samples: Float32Array;
	end: number;
}) {
	const bands = new Float32Array(PLAYER_BANDS);
	const first = Math.max(0, end - PLAYER_WINDOW);
	const last = Math.min(end, samples.length);
	if (first >= last) return bands;
	const cos = cosineTable();
	for (let i = 0; i < PLAYER_BANDS; i++) {
		let real = 0,
			imaginary = 0,
			phase = 0;
		for (let j = first; j < last; j++) {
			real += samples[j] * cos[phase];
			imaginary += samples[j] * cos[(phase + PLAYER_WINDOW / 4) & MASK];
			phase = (phase + START + i) & MASK;
		}
		bands[i] = Math.fround(Math.hypot(real, imaginary) / PLAYER_WINDOW);
	}
	return bands;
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
