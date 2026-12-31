import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getFFmpegPath } from "../../../ffmpeg/paths.js";

const run = promisify(execFile);
const RATE = 48000;
const MARGIN = 4800;
const SAMPLES = 16384;

async function readWindow({ file, first }: { file: string; first: number }) {
	const { stdout } = await run(
		getFFmpegPath(),
		[
			"-nostdin",
			"-v",
			"error",
			"-xerror",
			"-ss",
			String(first / RATE),
			"-i",
			file,
			"-map",
			"0:a:0",
			"-t",
			"0.6",
			"-ac",
			"1",
			"-ar",
			String(RATE),
			"-f",
			"f32le",
			"-",
		],
		{
			encoding: "buffer",
			windowsHide: true,
			timeout: 60000,
			maxBuffer: 256 * 1024,
		}
	);
	const samples = new Float32Array(Math.floor(stdout.length / 4));
	for (let i = 0; i < samples.length; i++)
		samples[i] = stdout.readFloatLE(i * 4);
	return samples;
}

interface Match {
	lagSamples: number;
	correlation: number;
	gain: number;
}

function locate({
	reference,
	target,
	exclude,
}: {
	reference: Float32Array;
	target: Float32Array;
	exclude?: number;
}): Match {
	let best = { lagSamples: 0, correlation: 0, gain: 0 };
	// Sample the full lag grid sparsely, then refine the winning peak at 48 kHz.
	for (const stride of [8, 1]) {
		const first =
			stride === 1 ? Math.max(-MARGIN, best.lagSamples - 8) : -MARGIN;
		const last = stride === 1 ? Math.min(MARGIN, best.lagSamples + 8) : MARGIN;
		best = { lagSamples: 0, correlation: 0, gain: 0 };
		let power = 0;
		for (let i = 0; i < target.length; i += stride)
			power += target[i] * target[i];
		if (power < 1e-10) break;
		for (let lag = first; lag <= last; lag++) {
			if (exclude !== undefined && Math.abs(exclude - lag) < 96) continue;
			const start = MARGIN - lag;
			let dot = 0;
			let energy = 0;
			for (let i = 0; i < target.length; i += stride) {
				const sample = reference[start + i];
				dot += target[i] * sample;
				energy += sample * sample;
			}
			if (energy < 1e-10) continue;
			const correlation = dot / Math.sqrt(energy * power);
			if (correlation > best.correlation)
				best = { lagSamples: lag, correlation, gain: dot / energy };
		}
	}
	return best;
}

/** A secondary peak must explain the residual, not just repeat a period of the source. */
export function compareAudioWindow({
	reference,
	output,
}: {
	reference: Float32Array;
	output: Float32Array;
}) {
	if (Math.min(reference.length, output.length) < SAMPLES + 2 * MARGIN)
		return null;
	const target = output.slice(MARGIN, MARGIN + SAMPLES);
	const primary = locate({ reference, target });
	if (primary.correlation < 0.35) return null;
	const residual = new Float32Array(SAMPLES);
	for (let i = 0; i < SAMPLES; i++) {
		residual[i] =
			target[i] - primary.gain * reference[MARGIN - primary.lagSamples + i];
	}
	const secondary = locate({
		reference,
		target: residual,
		exclude: primary.lagSamples,
	});
	const candidate =
		secondary.correlation > 0.45 && secondary.gain > 0.15 * primary.gain;
	return {
		primary,
		secondary,
		delaySamples: candidate
			? Math.abs(secondary.lagSamples - primary.lagSamples)
			: null,
	};
}

export async function checkReferenceAudio({
	file,
	referencePath,
	duration,
}: {
	file: string;
	referencePath: string;
	duration: number;
}) {
	const last = Math.floor(duration * RATE) - Math.ceil(0.65 * RATE);
	const starts =
		last < 0
			? []
			: [
					...new Set(
						[0.08, 0.23, 0.42, 0.58, 0.78, 0.92].map((fraction) =>
							Math.round(last * fraction)
						)
					),
				];
	const windows = await starts.reduce(
		async (pending, first) => {
			const results = await pending;
			const [reference, output] = await Promise.all([
				readWindow({ file: referencePath, first }),
				readWindow({ file, first }),
			]);
			results.push({
				seconds: (first + MARGIN) / RATE,
				match: compareAudioWindow({ reference, output }),
			});
			return results;
		},
		Promise.resolve(
			[] as Array<{
				seconds: number;
				match: ReturnType<typeof compareAudioWindow>;
			}>
		)
	);
	const matches = windows.flatMap((w) => (w.match ? [w.match] : []));
	const delays = matches.flatMap((m) =>
		m.delaySamples == null ? [] : [m.delaySamples]
	);
	const clusters: number[][] = [];
	for (const lag of delays.sort((a, b) => a - b)) {
		const lastGroup = clusters.at(-1);
		if (lastGroup && lag - lastGroup[0] <= 2) lastGroup.push(lag);
		else clusters.push([lag]);
	}
	const repeatedDelays = clusters
		.filter((group) => group.length > 1)
		.map((group) => group[Math.floor(group.length / 2)]);
	return {
		sampleRate: RATE,
		windows,
		matched: matches.length,
		repeatedDelays,
		maxAbsLagSamples: matches.length
			? Math.max(...matches.map((m) => Math.abs(m.primary.lagSamples)))
			: null,
	};
}
