import { execFile } from "node:child_process";
import {
	appendFile,
	mkdir,
	mkdtemp,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import type { Page } from "@playwright/test";
import ffmpegStaticPath from "ffmpeg-static";

const execFileAsync = promisify(execFile);
const TIMEBASE = 60;
const MAX_PENDING = 4;

interface Frame {
	data: string;
	sessionId: number;
	metadata: { timestamp?: number };
}

export function frameTick({
	startEpoch,
	elapsed,
	timestamp,
	previous,
}: {
	startEpoch: number;
	elapsed: number;
	timestamp?: number;
	previous?: number;
}): number {
	if (previous === undefined) return 0;
	const offset = (timestamp ?? Number.NaN) - startEpoch;
	const seconds =
		Number.isFinite(offset) && offset >= 0 && offset <= elapsed
			? offset
			: elapsed;
	return Math.max(previous, Math.round(seconds * TIMEBASE));
}

function frameEntry({ tick }: { tick: number }) {
	return `file ${tick}.jpg\noption framerate ${TIMEBASE}\n`;
}

function frameHold({ tick, next }: { tick: number; next: number }) {
	// Concat accumulates microseconds. Round the endpoints to avoid drift on long runs.
	const startUs = Math.round((tick * 1e6) / TIMEBASE);
	const endUs = Math.round((next * 1e6) / TIMEBASE);
	return `${frameEntry({ tick })}duration ${((endUs - startUs) / 1e6).toFixed(6)}\n`;
}

export function finalFrameEntries({
	tick,
	elapsed,
}: {
	tick: number;
	elapsed: number;
}) {
	// Concat only honors a final still's duration when followed by another packet.
	const finalTick = Math.round(elapsed * TIMEBASE) - 1;
	const hold = finalTick > tick ? frameHold({ tick, next: finalTick }) : "";
	return hold + frameEntry({ tick });
}

export function verifyScreenDuration({
	report,
	elapsed,
}: {
	report: string;
	elapsed: number;
}) {
	const duration = /Duration: (\d+):(\d+):(\d+\.\d+)/.exec(report);
	if (!duration) throw new Error("Missing duration in screencast MP4");
	const seconds =
		Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3]);
	if (!seconds || Math.abs(seconds - elapsed) > 2 / TIMEBASE) {
		throw new Error(
			`Screencast duration ${seconds}s differs from ${elapsed}s captured`
		);
	}
}

async function encode({
	folder,
	outputPath,
	elapsed,
}: {
	folder: string;
	outputPath: string;
	elapsed: number;
}) {
	if (!ffmpegStaticPath) throw new Error("ffmpeg-static is unavailable");
	const options = { cwd: folder, timeout: 120_000 };
	const staged = "capture.mp4";
	await execFileAsync(
		ffmpegStaticPath,
		[
			"-nostdin",
			"-v",
			"error",
			"-xerror",
			"-f",
			"concat",
			"-safe",
			"0",
			"-i",
			"frames.txt",
			"-vf",
			"pad=ceil(iw/2)*2:ceil(ih/2)*2",
			"-fps_mode",
			"vfr",
			"-c:v",
			"libx264",
			"-bf",
			"0",
			"-preset",
			"veryfast",
			"-pix_fmt",
			"yuv420p",
			"-movflags",
			"+faststart",
			staged,
		],
		options
	);
	const { stderr } = await execFileAsync(
		ffmpegStaticPath,
		[
			"-nostdin",
			"-hide_banner",
			"-xerror",
			"-i",
			staged,
			"-frames:v",
			"1",
			"-f",
			"null",
			"-",
		],
		options
	);
	verifyScreenDuration({ report: stderr, elapsed });
	await rename(join(folder, staged), outputPath);
}

export async function startElectronScreencast({
	page,
	outputPath,
}: {
	page: Page;
	outputPath: string;
}): Promise<() => Promise<void>> {
	if (!outputPath.toLowerCase().endsWith(".mp4")) {
		throw new Error("Screencast output must be an MP4 file");
	}
	const directory = dirname(outputPath);
	await mkdir(directory, { recursive: true });
	await rm(outputPath, { force: true });
	const cdp = await page.context().newCDPSession(page);
	const folder = await mkdtemp(join(directory, ".screencast-")).catch(
		async (error) => {
			await cdp.detach().catch(() => {});
			throw error;
		}
	);
	const manifest = join(folder, "frames.txt");
	const startEpoch = Date.now() / 1000;
	const startClock = performance.now();
	const elapsed = () => (performance.now() - startClock) / 1000;
	let end: number | undefined;
	const markEnd = () => {
		end ??= elapsed();
	};
	let lastTick: number | undefined;
	let error: Error | undefined;
	let pending = Promise.resolve();
	let backlog = 0;

	function record({ data, metadata, sessionId }: Frame) {
		const acknowledge = () =>
			cdp.send("Page.screencastFrameAck", { sessionId }).catch((cause) => {
				if (end === undefined && !page.isClosed()) {
					error ??= new Error("Could not acknowledge screencast frame", {
						cause,
					});
				}
			});
		if (error || backlog >= MAX_PENDING || end !== undefined) {
			void acknowledge();
			return;
		}
		const previous = lastTick;
		const tick = frameTick({
			startEpoch,
			elapsed: elapsed(),
			timestamp: metadata.timestamp,
			previous,
		});
		lastTick = tick;
		backlog++;
		// CDP waits for acknowledgments, so defer them until the JPEG leaves memory.
		pending = pending
			.then(async () => {
				if (previous !== undefined && previous !== tick) {
					await appendFile(manifest, frameHold({ tick: previous, next: tick }));
				}
				await writeFile(join(folder, `${tick}.jpg`), data, "base64");
			})
			.catch((cause: unknown) => {
				error ??= new Error("Could not stage screencast frame", { cause });
			})
			.finally(() => {
				backlog--;
				return acknowledge();
			});
	}

	async function cleanUp() {
		page.off("close", markEnd);
		cdp.off("Page.screencastFrame", record);
		await pending;
		await cdp.detach().catch(() => {});
		await rm(folder, { recursive: true, force: true });
	}

	page.once("close", markEnd);
	cdp.on("Page.screencastFrame", record);
	try {
		await cdp.send("Page.startScreencast", {
			format: "jpeg",
			quality: 90,
			maxWidth: 1920,
			maxHeight: 1080,
		});
	} catch (cause) {
		await cleanUp();
		throw cause;
	}

	async function finish() {
		markEnd();
		const seconds = end ?? elapsed();
		try {
			if (!page.isClosed()) {
				await cdp.send("Page.stopScreencast").catch((cause) => {
					if (!page.isClosed()) throw cause;
				});
			}
			cdp.off("Page.screencastFrame", record);
			await pending;
			if (error) throw error;
			if (lastTick === undefined)
				throw new Error("No Electron screencast frames captured");
			await appendFile(
				manifest,
				finalFrameEntries({ tick: lastTick, elapsed: seconds })
			);
			await encode({ folder, outputPath, elapsed: seconds });
		} finally {
			await cleanUp();
		}
	}

	let stopped: Promise<void> | undefined;
	return () => {
		stopped ??= finish();
		return stopped;
	};
}
