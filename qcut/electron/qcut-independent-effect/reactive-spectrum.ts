import { frameMagnitudes } from "./player-fft.js";

export const CURTAIN_ID = "7533162049044516105";
export const PARTICLES_ID = "7626290519424978186";
const frequencyBins = 74;
export const FEATURE_BANDS = frequencyBins + 1;
export function hasReactiveSpectrum({ effectId }: { effectId: string }) {
	return effectId === CURTAIN_ID || effectId === PARTICLES_ID;
}

// Keep onset in the last slot. Native events carry this independently from the spectrum.
export function reactiveSpectrum({
	samples,
	end,
}: {
	samples: Float32Array;
	end: number;
}) {
	const bins = frameMagnitudes({
		samples,
		end,
		first: 1,
		count: frequencyBins,
	});
	const packet = new Float32Array(FEATURE_BANDS);
	packet.set(bins);
	// Compare adjacent short blocks so a sustained loud recording does not keep firing.
	let onset = 0;
	let prior = 0;
	for (let block = end - 2048; block < end; block += 256) {
		let energy = 0;
		for (let i = block; i < block + 256; i++) {
			const sample = samples[i] ?? 0;
			energy += sample * sample;
		}
		const rms = Math.sqrt(energy / 256);
		if (block >= end - 1024) onset = Math.max(onset, rms - prior);
		prior = rms;
	}
	packet[frequencyBins] = Math.min(1, 4 * onset);
	return packet;
}

export function readReactiveSpectrum({
	spectrum,
}: {
	spectrum?: Float32Array;
}) {
	if (spectrum === undefined) return { onset: 0, energy: 0 };
	if (
		spectrum.length !== FEATURE_BANDS ||
		spectrum.some((v) => !Number.isFinite(v) || v < 0)
	)
		throw new RangeError("Invalid reactive spectrum.");
	let energy = 0;
	for (let i = 0; i < frequencyBins; i++) energy += spectrum[i];
	return { onset: spectrum[frequencyBins], energy };
}
