import type { EncodedPacket } from "mediabunny";

export interface PictureSection {
	packets: EncodedPacket[];
	config: VideoDecoderConfig;
}

type Entry = { bytes: number; picture?: PictureSection; audio?: AudioBuffer };

export class RenderCache {
	private readonly entries = new Map<string, Entry>();
	private usedBytes = 0;
	private timer?: ReturnType<typeof setTimeout>;
	private readonly limit: number;
	constructor({ limit = 192 * 1024 * 1024 }: { limit?: number } = {}) {
		this.limit = limit;
	}
	read({ key }: { key: string }): Entry | undefined {
		const found = this.entries.get(key);
		if (found) {
			this.entries.delete(key);
			this.entries.set(key, found);
		}
		return found;
	}
	write({
		key,
		picture,
		audio,
	}: {
		key: string;
		picture?: PictureSection;
		audio?: AudioBuffer;
	}) {
		const bytes =
			key.length * 2 +
			(picture?.packets.reduce(
				(total, p) => total + p.data.byteLength + 192,
				0
			) ?? 0) +
			(audio ? audio.length * audio.numberOfChannels * 4 : 0);
		if (bytes > this.limit || (!audio && !picture)) return;
		this.remove({ key });
		for (const oldest of this.entries.keys()) {
			if (this.usedBytes + bytes <= this.limit) break;
			this.remove({ key: oldest });
		}
		this.entries.set(key, { bytes, picture, audio });
		this.usedBytes += bytes;
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.clear(), 5 * 60_000);
	}
	private remove({ key }: { key: string }) {
		const entry = this.entries.get(key);
		if (!entry) return;
		this.usedBytes -= entry.bytes;
		this.entries.delete(key);
	}
	clear() {
		clearTimeout(this.timer);
		this.entries.clear();
		this.usedBytes = 0;
	}
}

let lastProject: string | undefined;
const liveCache = new RenderCache();

export function projectRenderCache({ projectId }: { projectId: string }) {
	if (lastProject !== projectId) {
		liveCache.clear();
		lastProject = projectId;
	}
	return liveCache;
}
