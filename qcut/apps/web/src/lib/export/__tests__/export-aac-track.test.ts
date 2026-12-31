import { describe, expect, it } from "vitest";
import { EncodedPacket } from "mediabunny";
import { fitAacPacket } from "../export-aac-track";

describe("presentation duration of AAC access units", () => {
	const audio = { sampleRate: 48000, length: 288000 };
	function packetAt({ frame }: { frame: number }) {
		return new EncodedPacket(
			new Uint8Array([1, 2, 3]),
			"key",
			frame / audio.sampleRate,
			1024 / audio.sampleRate
		);
	}
	it.each([
		-2112, -1088, -64, 960, 286656,
	])("keeps whole packets at %i, including preroll", (frame) => {
		const packet = packetAt({ frame });
		expect(fitAacPacket({ packet, audio })).toBe(packet);
	});
	it("reports only valid samples in the final access unit without altering its bytes", () => {
		const packet = packetAt({ frame: 287680 });
		const tail = fitAacPacket({ packet, audio });
		expect(tail?.timestamp).toBe(packet.timestamp);
		expect(tail?.duration).toBe(320 / audio.sampleRate);
		expect(tail?.data).toEqual(packet.data);
		expect(packet.duration).toBe(1024 / audio.sampleRate);
	});
	it.each([288000, 288704])("omits pure encoder padding at %i", (frame) => {
		expect(fitAacPacket({ packet: packetAt({ frame }), audio })).toBeNull();
	});
});
