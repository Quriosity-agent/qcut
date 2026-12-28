import { reactiveSpectrum } from "./reactive-spectrum.js";
import { bassMeter } from "./bass-spectrum.js";
import {
	probeVideoSource,
	startFilterLabFfmpeg,
} from "../native-pipeline/filters/filter-lab-media.js";
import {
	PLAYER_RATE,
	PLAYER_WINDOW,
	playerAnalyzer,
	spectrumBands,
	spectrumEnd,
} from "./player-spectrum.js";

// Only the active window crosses stdout. Keep partial floats across chunks.
export async function openPlayerAudio({
	inputPath,
	frameRate,
	first,
	end,
	bass,
	reactive = false,
	signal,
}: {
	inputPath: string;
	frameRate: number;
	first: number;
	end: number;
	bass?: Parameters<typeof bassMeter>[0];
	reactive?: boolean;
	signal: AbortSignal;
}) {
	if (!(await probeVideoSource({ filePath: inputPath, signal })).hasAudio)
		return;
	const offset = Math.max(
		0,
		spectrumEnd({ seconds: first / frameRate }) - PLAYER_WINDOW
	);
	const limit = spectrumEnd({ seconds: (end - 1) / frameRate });
	// Demuxer seeks can round to a container tick or lose AAC priming.
	// Trim on the resampled clock while the video prefix is being encoded.
	const filters = [
		`aresample=${PLAYER_RATE}:async=1:first_pts=0`,
		"pan=mono|c0=c0",
		`atrim=start_sample=${offset}:end_sample=${limit}`,
		"asetpts=N/SR/TB",
	];
	const task = startFilterLabFfmpeg({
		signal,
		args: [
			"-i",
			inputPath,
			"-map",
			"0:a:0",
			"-vn",
			"-af",
			filters.join(","),
			"-f",
			"f32le",
			"pipe:1",
		],
	});
	task.process.stdin.end();
	const chunks = task.process.stdout[Symbol.asyncIterator]();
	let bytes: Buffer = Buffer.alloc(0);
	let start = offset;
	let eof = false;
	let lastFrame = -1;
	const read = (stop: number) => {
		const floats = Math.floor(bytes.byteLength / 4);
		const samples = new Float32Array(bytes.buffer, bytes.byteOffset, floats);
		if (reactive) return reactiveSpectrum({ samples, end: stop - start });
		return spectrumBands({ samples, end: stop - start, bass: Boolean(bass) });
	};
	const analyze = playerAnalyzer({ read });
	const meter = bass ? bassMeter(bass) : null;
	async function readUntil(stop: number): Promise<void> {
		if (eof || start + Math.floor(bytes.byteLength / 4) >= stop) return;
		const chunk = await chunks.next();
		if (chunk.done) {
			await task.completion;
			eof = true;
			if (bytes.byteLength % 4) throw new Error("Truncated player audio.");
			return;
		}
		if (!(chunk.value instanceof Uint8Array))
			throw new Error("Invalid audio packet.");
		const packet = Buffer.concat([bytes, chunk.value]);
		const discard = Math.max(
			0,
			Math.min(stop - start, Math.floor(packet.length / 4)) - PLAYER_WINDOW
		);
		bytes = packet.subarray(discard * 4);
		start += discard;
		return readUntil(stop);
	}
	return {
		completion: task.completion,
		async sample({ frame }: { frame: number }) {
			if (frame !== lastFrame + 1)
				throw new RangeError("Expected sequential audio frames.");
			signal.throwIfAborted();
			const stop = spectrumEnd({ seconds: (first + frame) / frameRate });
			await readUntil(stop);
			lastFrame = frame;
			if (reactive) return read(stop);
			return meter
				? meter({ bins: read(stop) })
				: analyze({ frame, frameRate, first });
		},
	};
}
