/**
 * Run with node scripts/create-portrait-review-fixtures.mjs <scratch-folder>.
 * Every run creates its own directory. Only synthetic video and test noise.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { join, resolve } from "node:path";

const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const parent = process.argv[2];
if (!parent) throw new Error("Pass a scratch folder for the generated media.");
mkdirSync(resolve(parent), { recursive: true });
const work = mkdtempSync(join(resolve(parent), "portrait-qa-"));

function render({ args, output }) {
	execFileSync(
		ffmpeg,
		["-hide_banner", "-nostdin", "-loglevel", "error", "-n", ...args, output],
		{ cwd: work, windowsHide: true, stdio: "inherit" }
	);
}

const picture = [
	"-pix_fmt",
	"yuv420p",
	"-c:v",
	"libx264",
	"-preset",
	"ultrafast",
	"-threads",
	"4",
	"-crf",
	"19",
];
const sound = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000"];
render({
	output: "guide.wav",
	args: [
		"-f",
		"lavfi",
		"-i",
		"anoisesrc=seed=573:color=pink:r=48000:d=4:a=0.12",
		"-ac",
		"2",
		"-c:a",
		"pcm_s16le",
	],
});
const pattern = [
	"testsrc2=size=540x960:rate=30:duration=4",
	"drawbox=x=0:y=0:w=iw:h=52:color=yellow:t=fill",
	"drawbox=x=0:y=ih-52:w=iw:h=52:color=magenta:t=fill",
	"drawbox=x=0:y=0:w=90:h=120:color=white:t=fill",
	"scale=1080:1920:flags=neighbor",
].join(",");
render({
	output: "upright.mp4",
	args: ["-f", "lavfi", "-i", pattern, "-i", "guide.wav", ...picture, ...sound],
});
render({
	output: "camera.mp4",
	args: [
		"-i",
		"upright.mp4",
		"-vf",
		"scale=1728:3072,fps=30000/1001",
		...picture,
		"-c:a",
		"copy",
	],
});
const hasDisplayRotation = execFileSync(
	ffmpeg,
	["-hide_banner", "-h", "full"],
	{ encoding: "utf8", windowsHide: true, maxBuffer: 16 * 1024 * 1024 }
).includes("-display_rotation");
render({
	output: "turned.mp4",
	args: hasDisplayRotation
		? ["-display_rotation:v:0", "180", "-i", "camera.mp4", "-c", "copy"]
		: ["-i", "camera.mp4", "-c", "copy", "-metadata:s:v:0", "rotate=180"],
});
const metadata = JSON.parse(
	execFileSync(
		process.env.FFPROBE_PATH || "ffprobe",
		[
			"-v",
			"error",
			"-select_streams",
			"v:0",
			"-show_entries",
			"stream_side_data=rotation:stream_tags=rotate",
			"-of",
			"json",
			"turned.mp4",
		],
		{ cwd: work, encoding: "utf8", windowsHide: true }
	)
);
const stream = metadata.streams?.[0];
const angle =
	stream?.side_data_list?.find((entry) => entry.rotation !== undefined)
		?.rotation ?? stream?.tags?.rotate;
if (Math.abs(Number(angle)) !== 180)
	throw new Error(
		"The generated file is missing the 180 degree display rotation."
	);
render({
	output: "landscape.mp4",
	args: [
		"-i",
		"upright.mp4",
		"-vf",
		"transpose=cclock",
		...picture,
		"-c:a",
		"copy",
	],
});
render({
	output: "bad-borders.mp4",
	args: [
		"-i",
		"upright.mp4",
		"-vf",
		"crop=1080:1080:0:420,pad=1080:1920:0:420:black",
		...picture,
		"-c:a",
		"copy",
	],
});
for (const delay of [1024, 1440]) {
	render({
		output: `bad-copy-${delay}.mp4`,
		args: [
			"-i",
			"upright.mp4",
			"-i",
			"guide.wav",
			"-filter_complex",
			`[1:a]asplit=2[one][two];[two]adelay=${delay}S:all=1[late];[one][late]amix=inputs=2:duration=first:normalize=0[out]`,
			"-map",
			"0:v",
			"-map",
			"[out]",
			"-c:v",
			"copy",
			...sound,
		],
	});
}
console.log(work);
