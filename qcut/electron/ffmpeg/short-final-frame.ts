import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { getFFprobePath } from "./paths.js";
import type { VideoProbeResult } from "./types.js";

export function positiveRate({ rate }: { rate?: string }): number | undefined {
	if (!rate) return;
	const [numerator, denominator = "1"] = rate.split("/");
	const fps = Number(numerator) / Number(denominator);
	return Number.isFinite(fps) && fps > 0 ? fps : undefined;
}

// Packet order can differ from presentation order when an encoder uses B-frames.
async function matchesPresentationGrid({
	path,
	count,
	origin,
	step,
}: {
	path: string;
	count: number;
	origin: number;
	step: number;
}): Promise<boolean> {
	const tool = await getFFprobePath();
	const seen = new Uint8Array(Math.ceil(count / 8));
	const child = spawn(
		tool,
		[
			"-v",
			"error",
			"-select_streams",
			"V:0",
			"-show_entries",
			"packet=pts",
			"-of",
			"csv=p=0",
			"-i",
			path,
		],
		{ windowsHide: true, stdio: ["ignore", "pipe", "ignore"], timeout: 30_000 }
	);
	return new Promise((resolve) => {
		let received = 0;
		let valid = true;
		const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
		child.once("error", () => resolve(false));
		lines.once("error", () => resolve(false));
		lines.on("line", (line) => {
			if (!valid || !line) return;
			const pts = Number(line.split(",", 1)[0]);
			const index = Math.round((pts - origin) / step);
			const mask = 1 << (index & 7);
			if (
				!Number.isSafeInteger(pts) ||
				index < 0 ||
				index >= count ||
				Math.abs(pts - (origin + index * step)) > 0.500001 ||
				(seen[index >> 3] & mask) !== 0
			) {
				valid = false;
				child.kill();
				return;
			}
			seen[index >> 3] |= mask;
			received++;
		});
		child.once("close", (code) =>
			resolve(valid && code === 0 && received === count)
		);
	});
}

/** The muxer may end the last frame exactly at the cut, raising avg_frame_rate. */
export async function shortFinalFrameRate({
	probe,
}: {
	probe: VideoProbeResult;
}): Promise<number | undefined> {
	const fps = positiveRate({ rate: probe.fps });
	const average = positiveRate({ rate: probe.averageFps });
	const tick = positiveRate({ rate: probe.timeBase });
	const { frameCount, videoStart, videoDuration } = probe;
	if (
		!fps ||
		!average ||
		!tick ||
		!frameCount ||
		!videoDuration ||
		videoStart === undefined ||
		!Number.isFinite(videoStart) ||
		!Number.isSafeInteger(frameCount) ||
		frameCount < 2 ||
		frameCount > 2 ** 25 || // Limit the timestamp bitmap to 4 MiB.
		fps * tick >= 1 ||
		average <= fps ||
		Math.abs(frameCount / average - videoDuration) > tick + 0.000001 ||
		videoDuration * fps <= frameCount - 1 ||
		videoDuration * fps >= frameCount
	)
		return;
	try {
		const matched = await matchesPresentationGrid({
			path: probe.path,
			count: frameCount,
			origin: Math.round(videoStart / tick),
			step: 1 / (tick * fps),
		});
		if (matched) return fps;
	} catch {
		// Keep the measured average if the packet timestamps cannot be confirmed.
		return;
	}
}
