import type { AudioFile, VideoProbeResult, VideoSource } from "./types";

function matchesRate({ rate, fps }: { rate: string; fps: number }): boolean {
	const [num, den = "1"] = rate.split("/");
	const value = Number(num) / Number(den);
	return Number.isFinite(value) && Math.abs(value - fps) < 0.001;
}

/** Validate actual streams before concat inherits only the first stream's display matrix. */
export function canCopyPicture({
	probes,
	width,
	height,
	fps,
}: {
	probes: VideoProbeResult[];
	width: number;
	height: number;
	fps: number;
}): boolean {
	const first = probes[0];
	return (
		!!first &&
		probes.every(
			(probe) =>
				probe.width === width &&
				probe.height === height &&
				!probe.rotation &&
				probe.codec === first.codec &&
				probe.pix_fmt === first.pix_fmt &&
				probe.sourceColor?.space === first.sourceColor?.space &&
				probe.sourceColor?.range === first.sourceColor?.range &&
				probe.sourceColor?.primaries === first.sourceColor?.primaries &&
				probe.sourceColor?.transfer === first.sourceColor?.transfer &&
				probe.timeBase === first.timeBase &&
				probe.hasAudio === first.hasAudio &&
				matchesRate({ rate: probe.fps, fps }) &&
				(!probe.averageFps || matchesRate({ rate: probe.averageFps, fps }))
		)
	);
}

/** A copy rejected after probing still needs one audio input for each audible source. */
export function copyFallbackAudio({
	probes,
	sources,
}: {
	probes: VideoProbeResult[];
	sources: VideoSource[];
}): AudioFile[] {
	return sources.flatMap(
		(
			{ path, startTime, duration, trimStart, trimEnd, elementId, trackId },
			index
		) =>
			probes[index]?.hasAudio
				? [
						{
							path,
							startTime,
							duration,
							trimStart,
							trimEnd,
							elementId,
							trackId,
						},
					]
				: []
	);
}
