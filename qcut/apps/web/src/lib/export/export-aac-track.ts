import {
	AudioBufferSource,
	EncodedAudioPacketSource,
	Mp4OutputFormat,
	NullTarget,
	Output,
	type EncodedPacket,
} from "mediabunny";
import { measureAacEncoderPriming } from "./aac-encoder-priming";
import { exportProfiler } from "./export-profiler";

export function fitAacPacket({
	packet,
	audio,
}: {
	packet: EncodedPacket;
	audio: Pick<AudioBuffer, "sampleRate" | "length">;
}): EncodedPacket | null {
	// Keep negative timestamps. MP4's edit list needs the complete encoder preroll.
	const remaining =
		audio.length - Math.round(packet.timestamp * audio.sampleRate);
	if (remaining <= 0) return null;
	if (Math.round(packet.duration * audio.sampleRate) <= remaining)
		return packet;
	return packet.clone({ duration: remaining / audio.sampleRate });
}

export async function prepareAacTrack({
	audio,
	bitrate,
	signal,
}: {
	audio: AudioBuffer;
	bitrate: number;
	signal: AbortSignal;
}) {
	const primingFrames = await exportProfiler
		.time("audio-priming", () =>
			measureAacEncoderPriming({
				sampleRate: audio.sampleRate,
				numberOfChannels: audio.numberOfChannels,
				bitrate,
			})
		)
		.catch((error: unknown) => {
			console.warn(
				"[ExportEngineMuxer] AAC encoder priming not measured; audio may start late:",
				error
			);
			return null;
		});
	signal.throwIfAborted();
	if (primingFrames === null) {
		// An unknown amount of valid audio could extend past the nominal end.
		const source = new AudioBufferSource(
			{ codec: "aac", bitrate },
			{ startTimestamp: 0 }
		);
		return { source, encode: () => source.add(audio) };
	}

	const startTimestamp = -primingFrames / audio.sampleRate;
	const source = new EncodedAudioPacketSource("aac");
	async function encode() {
		signal.throwIfAborted();
		const sink = new Output({
			format: new Mp4OutputFormat(),
			target: new NullTarget(),
		});
		let pending = Promise.resolve();
		let writeError: unknown;
		const encoder = new AudioBufferSource(
			{
				codec: "aac",
				bitrate,
				onEncodedPacket(packet, meta) {
					const fitted = fitAacPacket({ packet, audio });
					if (!fitted || signal.aborted || writeError) return;
					pending = pending
						.then(async () => {
							if (writeError || signal.aborted) return;
							await source.add(fitted, meta);
						})
						.catch((error: unknown) => {
							writeError = error ?? new Error("Unable to write AAC packet");
						});
				},
			},
			{ startTimestamp }
		);
		sink.addAudioTrack(encoder);
		const cancel = () => {
			void sink.cancel().catch(() => {});
		};
		signal.addEventListener("abort", cancel, { once: true });
		try {
			await sink.start();
			await encoder.add(audio);
			await sink.finalize();
			await pending;
			signal.throwIfAborted();
			if (writeError) throw writeError;
		} finally {
			signal.removeEventListener("abort", cancel);
			if (sink.state === "started") cancel();
		}
	}
	return { source, encode };
}
