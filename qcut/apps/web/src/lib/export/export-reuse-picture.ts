import {
	EncodedVideoPacketSource,
	Mp4OutputFormat,
	NullTarget,
	Output,
	VideoSampleSource,
	type EncodedPacket,
	type VideoSample,
} from "mediabunny";
import type { PictureSection, RenderCache } from "./export-reuse-cache";
import { exportProfiler } from "./export-profiler";

interface SectionPlan {
	first: number;
	count: number;
	duration: number;
}

function encodeSection({ bitrate }: { bitrate: number }) {
	const output = new Output({
		format: new Mp4OutputFormat(),
		target: new NullTarget(),
	});
	const packets: EncodedPacket[] = [];
	let config: VideoDecoderConfig | undefined;
	const source = new VideoSampleSource({
		codec: "avc",
		bitrate,
		hardwareAcceleration: "no-preference",
		onEncodedPacket: (packet, meta) => {
			if (meta?.decoderConfig) config = meta.decoderConfig;
			packets.push(packet);
		},
	});
	output.addVideoTrack(source);
	return {
		output,
		source,
		async finish(): Promise<PictureSection> {
			await output.finalize();
			if (!config || packets[0]?.type !== "key")
				throw new Error(
					"The video encoder did not produce an independently decodable section."
				);
			return { packets, config };
		},
	};
}

function configIdentity({ config }: { config: VideoDecoderConfig }) {
	const desc = config.description;
	const bytes =
		desc &&
		(ArrayBuffer.isView(desc)
			? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength)
			: new Uint8Array(desc));
	return JSON.stringify([
		config.codec,
		config.codedWidth,
		config.codedHeight,
		config.colorSpace,
		bytes && Array.from(bytes),
	]);
}

/** Each section starts with a fresh IDR. No picture references cross the cache boundary. */
export function createSectionWriter({
	bitrate,
	cache,
	firstFrame,
	fps,
	duration,
	totalFrames,
	pictureKey,
	signal,
}: {
	bitrate: number;
	cache: RenderCache;
	firstFrame: number;
	fps: number;
	duration: number;
	totalFrames: number;
	pictureKey: (plan: SectionPlan) => Promise<string>;
	signal: AbortSignal;
}) {
	const target = new EncodedVideoPacketSource("avc");
	const block = Math.max(1, Math.round(fps * 2));
	let session: ReturnType<typeof encodeSection> | undefined;
	let codecIdentity: string | undefined;
	let active: { start: number; count: number; key: string } | undefined;

	async function publish({
		section,
		start,
		count,
	}: {
		section: PictureSection;
		start: number;
		count: number;
	}) {
		const { packets, config } = section;
		const signature = configIdentity({ config });
		codecIdentity ??= signature;
		if (signature !== codecIdentity || packets.length !== count) {
			throw new Error(
				"The encoder changed its stream configuration. Retry without --reuse-render."
			);
		}
		const first = packets[0].timestamp;
		const slots = new Set(
			packets.map((packet) => Math.round((packet.timestamp - first) * fps))
		);
		if (
			slots.size !== count ||
			Math.min(...slots) !== 0 ||
			Math.max(...slots) !== count - 1
		)
			throw new Error("Missing or duplicate video samples in render section.");
		// Preserve decode order even when the encoder emits B frames.
		await packets.reduce(async (pending, packet, index) => {
			await pending;
			signal.throwIfAborted();
			const frame = start + Math.round((packet.timestamp - first) * fps);
			await target.add(
				packet.clone({ timestamp: frame / fps }),
				index === 0 ? { decoderConfig: config } : undefined
			);
		}, Promise.resolve());
	}

	async function begin({ frame }: { frame: number }): Promise<number> {
		const first = firstFrame + frame;
		const count = Math.min(block - (first % block), totalFrames - frame);
		const seconds =
			frame + count === totalFrames ? duration - frame / fps : count / fps;
		const key = await pictureKey({
			first,
			count,
			duration: Math.round(seconds * 1e6),
		});
		const hit = cache.read({ key })?.picture;
		if (hit) {
			await publish({ section: hit, start: frame, count });
			exportProfiler.count("reused-video-frames", count);
			return count;
		}
		active = { start: frame, key, count };
		session = encodeSection({ bitrate });
		await session.output.start();
		exportProfiler.count("rendered-video-frames", count);
		return 0;
	}

	async function add({
		sample,
		frame,
	}: {
		sample: VideoSample;
		frame: number;
	}) {
		if (!active || !session) throw new Error("No video section is open.");
		await session.source.add(sample);
		if (frame + 1 !== active.start + active.count) return;
		const section = await session.finish();
		session = undefined;
		await publish({ section, start: active.start, count: active.count });
		cache.write({ key: active.key, picture: section });
		active = undefined;
	}

	return {
		target,
		begin,
		add,
		atBoundary: ({ frame }: { frame: number }) =>
			frame === 0 || (firstFrame + frame) % block === 0,
		dispose: async () => {
			if (session) await session.output.cancel().catch(() => {});
		},
	};
}
