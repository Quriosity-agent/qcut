import { buildJianyingRawDecodeFilter } from "../jianying-transition/video-filters.js";

export function effectDecodeFilter(
	options: Parameters<typeof buildJianyingRawDecodeFilter>[0]
) {
	// AAC priming can shift PTS by half a frame. Raw video begins at frame zero.
	return `setpts=PTS-STARTPTS,${buildJianyingRawDecodeFilter(options)}`;
}

// Keep the source audio unmodified on both render paths.
export function effectEncodeArgs({
	width,
	height,
	frameRate,
	rawPath,
	inputPath,
	outputPath,
}: {
	width: number;
	height: number;
	frameRate: number;
	rawPath: string;
	inputPath: string;
	outputPath: string;
}): string[] {
	const inputs = [
		"-f",
		"rawvideo",
		"-pixel_format",
		"rgba",
		"-video_size",
		`${width}x${height}`,
		"-framerate",
		String(frameRate),
		"-i",
		rawPath,
		"-i",
		inputPath,
		"-map",
		"0:v:0",
		"-map",
		"1:a?",
		"-c:a",
		"copy",
	];
	if (outputPath.toLowerCase().endsWith(".mkv")) {
		// FFV1 BGRA keeps 8-bit alpha and RGB values even for transparent pixels.
		return [
			...inputs,
			"-c:v",
			"ffv1",
			"-pix_fmt",
			"bgra",
			"-threads:v",
			"2",
			outputPath,
		];
	}
	return [
		...inputs,
		"-vf",
		"scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p,setparams=range=limited:color_primaries=bt709:color_trc=bt709:colorspace=bt709",
		"-c:v",
		"libx264",
		"-preset",
		"medium",
		"-crf",
		"18",
		"-color_range",
		"tv",
		"-colorspace",
		"bt709",
		"-color_trc",
		"bt709",
		"-color_primaries",
		"bt709",
		"-movflags",
		"+faststart",
		outputPath,
	];
}
