import { spawn } from "node:child_process";
import { getFFmpegPath } from "../../../ffmpeg/paths.js";
import { parseEbur128Report } from "../../../ffmpeg/ebur128-report.js";
import { pictureAudit } from "./picture.js";

/** One linear decode. Only two luma frames and the meter's last lines stay in memory. */
export async function auditDecode({
	file,
	width,
	height,
	fps,
	hasAudio,
	timeoutMs,
}: {
	file: string;
	width: number;
	height: number;
	fps: number;
	hasAudio: boolean;
	timeoutMs: number;
}) {
	const scale = 160 / Math.max(width, height);
	const proxyWidth = Math.max(2, Math.round(width * scale));
	const proxyHeight = Math.max(2, Math.round(height * scale));
	const audit = pictureAudit({ width: proxyWidth, height: proxyHeight, fps });
	const args = [
		"-nostdin",
		"-hide_banner",
		"-nostats",
		"-xerror",
		"-i",
		file,
		"-map",
		"0:V:0",
		"-vf",
		`scale=${proxyWidth}:${proxyHeight}:flags=area,format=gray`,
		"-fps_mode",
		"passthrough",
		"-f",
		"rawvideo",
		"pipe:1",
	];
	if (hasAudio)
		args.push(
			"-map",
			"0:a:0",
			"-af",
			"ebur128=peak=true:framelog=verbose,astats=metadata=0:reset=0",
			"-f",
			"null",
			"-"
		);
	const child = spawn(getFFmpegPath(), args, {
		stdio: ["ignore", "pipe", "pipe"],
		windowsHide: true,
		timeout: timeoutMs,
	});
	let stderr = "";
	child.stdout.on("data", (chunk: Buffer) => audit.write({ chunk }));
	child.stderr.setEncoding("utf8").on("data", (data: string) => {
		stderr = (stderr + data).slice(-65536);
	});
	await new Promise<void>((resolve, reject) => {
		child.once("error", reject);
		child.once("close", (code, signal) => {
			if (code === 0) resolve();
			else
				reject(
					new Error(
						`Export decode failed (${signal ?? code}): ${stderr.slice(-600)}`
					)
				);
		});
	});
	const picture = audit.finish();
	if (!hasAudio) return { picture };
	const { integratedLufs, truePeakDbtp, samplePeakDb } = parseEbur128Report({
		stderr,
	});
	return { picture, audio: { integratedLufs, truePeakDbtp, samplePeakDb } };
}
