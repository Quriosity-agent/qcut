import type { Readable } from "node:stream";
import { startFilterLabFfmpeg } from "../native-pipeline/filters/filter-lab-media.js";
async function* frames({ stdout, bytes }: { stdout: Readable; bytes: number }) {
	const frame = Buffer.allocUnsafe(bytes);
	let offset = 0;
	for await (const chunk of stdout) {
		for (let start = 0; start < chunk.length; ) {
			const size = Math.min(bytes - offset, chunk.length - start);
			frame.set(chunk.subarray(start, start + size), offset);
			start += size;
			offset += size;
			if (offset === bytes) {
				yield frame;
				offset = 0;
			}
		}
	}
	throw new Error("Unexpected end of video texture.");
}

export function openVideoTexture({
	filename,
	active,
	count,
	frameBytes,
	cacheBytes = 0,
}: {
	filename: string;
	active: AbortSignal;
	count: number;
	frameBytes: number;
	cacheBytes?: number;
}) {
	if (
		!Number.isSafeInteger(count) ||
		count < 1 ||
		!Number.isSafeInteger(frameBytes) ||
		frameBytes < 1 ||
		frameBytes > 4096 * 4096 * 1.5
	)
		throw new RangeError("Invalid texture stream.");
	active.throwIfAborted();
	const decoder = startFilterLabFfmpeg({
		signal: active,
		args: [
			"-stream_loop",
			"-1",
			"-threads",
			"2",
			"-i",
			filename,
			"-map",
			"0:v:0",
			"-fps_mode",
			"passthrough",
			"-pix_fmt",
			"yuv420p",
			"-f",
			"rawvideo",
			"pipe:1",
		],
	});
	decoder.process.stdin.end();
	// A looped decoder can be blocked writing into a full pipe when the effect ends.
	const close = () => {
		decoder.process.stdout.destroy();
		decoder.process.kill("SIGKILL");
	};
	const closed = new Promise<void>((resolve) => {
		decoder.process.once("close", () => {
			active.removeEventListener("abort", close);
			resolve();
		});
	});
	active.addEventListener("abort", close, { once: true });
	if (active.aborted) close();
	const stream = frames({
		stdout: decoder.process.stdout,
		bytes: frameBytes,
	});
	let cursor = -1;

	const capacity = Math.floor(
		Math.max(0, Math.min(cacheBytes, 128 * 1024 * 1024)) / frameBytes
	);
	const stored = new Map<number, Buffer>();
	let last: Buffer | undefined;
	async function next({ index }: { index: number }): Promise<Buffer> {
		const result = await stream.next().catch(async (error: unknown) => {
			active.throwIfAborted();
			// FFmpeg reports decoder errors at process close, after stdout has ended.
			await decoder.completion;
			throw error;
		});
		if (result.done) throw new Error("No decoded video texture.");
		cursor = (cursor + 1) % count;
		if (cursor !== index) return next({ index });

		// The decoder reuses its buffer. Only retain copies within this session's budget.
		if (stored.size < capacity) stored.set(index, Buffer.from(result.value));
		last = result.value;
		return result.value;
	}
	return {
		completion: closed,
		read({ index }: { index: number }) {
			active.throwIfAborted();
			if (!Number.isSafeInteger(index) || index < 0 || index >= count)
				throw new RangeError("Invalid texture frame.");
			if (index === cursor && last) return Promise.resolve(last);
			const cached = stored.get(index);
			return cached ? Promise.resolve(cached) : next({ index });
		},
	};
}
