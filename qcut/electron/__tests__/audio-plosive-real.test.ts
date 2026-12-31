import { execFileSync, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { getFFmpegPath } from "../ffmpeg/paths.js";
import { plosiveFilter } from "../ffmpeg-audio-effects.js";

const ffmpeg = getFFmpegPath();
const available =
	spawnSync(ffmpeg, ["-version"], { windowsHide: true }).status === 0;
function levels({ filter }: { filter: string }) {
	const output = execFileSync(
		ffmpeg,
		[
			"-nostdin",
			"-v",
			"error",
			"-f",
			"lavfi",
			"-i",
			"aevalsrc=0.2*sin(2*PI*40*t)+0.2*sin(2*PI*1000*t):s=48000:d=1",
			"-af",
			filter,
			"-f",
			"f32le",
			"pipe:1",
		],
		{ windowsHide: true, timeout: 15000 }
	);
	expect(output.length).toBe(48000 * 4);
	return [40, 1000].map((hz) => {
		let sin = 0;
		let cos = 0;
		for (let i = 24000; i < 48000; i++) {
			const sample = output.readFloatLE(i * 4);
			const phase = (2 * Math.PI * hz * i) / 48000;
			sin += sample * Math.sin(phase);
			cos += sample * Math.cos(phase);
		}
		return 20 * Math.log10(Math.hypot(sin, cos) / 2400);
	});
}

describe.skipIf(!available)("microphone low cut with real FFmpeg", () => {
	it("attenuates the low-frequency burst while preserving the voice band and sample count", () => {
		const filter = plosiveFilter({
			audio: { repair: { dePlosive: { enabled: true, amount: 85 } } },
		});
		if (!filter) throw new Error("Expected an active filter");
		const [low, mid] = levels({ filter });
		expect(low).toBeLessThan(-20);
		expect(Math.abs(mid)).toBeLessThan(0.05);
		expect(
			plosiveFilter({
				audio: { repair: { dePlosive: { enabled: false, amount: 85 } } },
			})
		).toBeUndefined();
	}, 20000);
});
