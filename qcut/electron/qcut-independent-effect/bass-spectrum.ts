import {
	BASS_START,
	BASS_COUNT,
	PLAYER_RATE,
	PLAYER_WINDOW,
	spectrumBands,
	spectrumEnd,
} from "./player-spectrum.js";
export const BASS_EFFECT_ID = "7620275300651273510";

function aWeight({ hz }: { hz: number }) {
	const x = hz * hz;
	return (
		(12194 ** 2 * x * x) /
		((x + 20.6 ** 2) *
			Math.sqrt((x + 107.7 ** 2) * (x + 737.9 ** 2)) *
			(x + 12194 ** 2) *
			0.79434117759653)
	);
}
// Native low-band weighting labels FFT index k-1 with the frequency of bin k.
const weights = Array.from({ length: BASS_COUNT }, (_, i) =>
	aWeight({ hz: ((i + BASS_START + 1) * PLAYER_RATE) / PLAYER_WINDOW })
);
interface BassSettings {
	adjustValues?: readonly { key: string; value: number }[];
}
export function bassNormalizer() {
	let peak = 0;
	let frames = 0;
	return ({ bins }: { bins: Float32Array }) => {
		if (bins.length !== BASS_COUNT)
			throw new RangeError("Invalid bass spectrum.");
		let power = 0;
		for (let i = 0; i < BASS_COUNT; i++) power += (bins[i] * weights[i]) ** 2;
		const energy = 2 * Math.sqrt(power / BASS_COUNT);
		if (!Number.isFinite(energy)) throw new RangeError("Invalid bass energy.");
		if (!frames) peak = Math.max(energy * 2, 1e-6);
		peak = energy > peak ? energy : peak * 0.99;
		const ratio = peak ? Math.min(energy / peak, 1) : 0;
		frames++;
		const t = Math.min(1, frames / 5);
		const start = Math.min(energy, 1);
		return start + (ratio - start) * t;
	};
}
export function bassMeter({ adjustValues = [] }: BassSettings) {
	const threshold = adjustValues.find(
		({ key }) => key === "effects_adjust_filter"
	)?.value;
	const color = adjustValues.find(
		({ key }) => key === "effects_adjust_color"
	)?.value;

	const normalize = bassNormalizer();
	const history: number[] = [];
	return ({ bins }: { bins: Float32Array }) => {
		history.push(normalize({ bins }));
		if (history.length > 3) history.shift();
		// The flicker hash depends on rounding only after the three-frame average.
		return Float32Array.of(
			bassProgress({ spectrum: history, threshold, color })
		);
	};
}
function curve({ x, kind }: { x: number; kind: number }): number {
	switch (kind) {
		case 1:
			return x * x;
		case 2:
			return x ** 4;
		case 3:
			return 1 - Math.sqrt(1 - x * x);
		case 4:
		case 5:
		case 6:
			return 1 - curve({ x: 1 - x, kind: kind - 3 });
		case 7:
		case 8:
		case 9:
			return x < 0.5
				? 0.5 * curve({ x: 2 * x, kind: kind - 6 })
				: 1 - 0.5 * curve({ x: 2 - 2 * x, kind: kind - 6 });
		case 10:
			return 1 - x;
		default:
			return x;
	}
}
function bassProgress({
	spectrum,
	threshold = 0.3,
	color = 0.5,
}: {
	spectrum: number[];
	threshold?: number;
	color?: number;
}) {
	let sum = 0;
	for (const level of spectrum)
		sum += level * Math.min(1, Math.max(0, (level - threshold + 0.1) / 0.2));
	return curve({ x: sum / spectrum.length, kind: Math.floor(color * 10) });
}

interface BassPosition extends BassSettings {
	first: number;
	frame: number;
	layerIndex: number;
}

export function bassTimeline({
	samples,
	fps,
}: {
	samples: Float32Array;
	fps: number;
}) {
	const layers = new Map<
		number,
		{
			first: number;
			controls: string;
			levels: number[];
			meter: ReturnType<typeof bassMeter>;
		}
	>();
	function cursor({ first, frame, adjustValues, layerIndex }: BassPosition) {
		if (
			!Number.isSafeInteger(frame) ||
			frame < 0 ||
			!Number.isSafeInteger(first) ||
			first < 0 ||
			!Number.isFinite(fps) ||
			fps <= 0 ||
			frame >= fps * 86400
		)
			throw new RangeError("Invalid bass timeline position.");
		const controls = JSON.stringify(adjustValues ?? []);
		let entry = layers.get(layerIndex);
		if (!entry || entry.first !== first || entry.controls !== controls) {
			entry = {
				first,
				controls,
				levels: [],
				meter: bassMeter({ adjustValues }),
			};
			layers.set(layerIndex, entry);
		}
		const { meter, levels } = entry;
		// A seek keeps its own entry if another caller changes the controls while it yields.
		return {
			levels,
			advance({ through, signal }: { through: number; signal?: AbortSignal }) {
				while (levels.length <= through) {
					signal?.throwIfAborted();
					const end = spectrumEnd({ seconds: (first + levels.length) / fps });
					const bins = spectrumBands({ samples, end, bass: true });
					levels.push(meter({ bins })[0]);
				}
			},
		};
	}
	function read({ ...position }: BassPosition) {
		const { levels, advance } = cursor(position);
		advance({ through: position.frame });
		return Float32Array.of(levels[position.frame]);
	}
	async function readAsync({
		signal,
		...position
	}: BassPosition & { signal?: AbortSignal }) {
		signal?.throwIfAborted();
		const { levels, advance } = cursor(position);
		const { frame } = position;
		function resume(): Float32Array | Promise<Float32Array> {
			signal?.throwIfAborted();
			// A macrotask between FFT batches lets cancellation and preview input run.
			advance({ through: Math.min(frame, levels.length + 15), signal });
			if (levels.length > frame) return Float32Array.of(levels[frame]);
			return new Promise<void>((resolve) => setTimeout(resolve, 0)).then(
				resume
			);
		}
		return resume();
	}
	return Object.assign(read, { readAsync });
}
