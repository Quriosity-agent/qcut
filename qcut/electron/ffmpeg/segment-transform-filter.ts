/**
 * Media element transform → ffmpeg filter chain for the segment export
 * pipeline. Mirrors the preview's application order (scale, then rotate,
 * then translate; opacity last) so exports match what the editor shows.
 * Static sizes are computed numerically in TS; linear position keyframes
 * (L4) become time-varying crop expressions with `\,`-escaped commas. The
 * pipeline composites segments over an opaque black canvas, so opacity is
 * premultiplied against black via colorchannelmixer; linear opacity keyframes
 * drive that same filter frame by frame. Rotation is degrees,
 * screen-clockwise positive (ffmpeg rotate's own convention, same as the
 * editor's element rotation).
 */

/**
 * One linear keyframe in TIMELINE seconds. The value is canvas pixels on a
 * position track and 0–1 on the opacity track.
 */
export interface SegmentPositionKeyframe {
	timeSeconds: number;
	value: number;
}

export interface SegmentTransform {
	x: number;
	y: number;
	rotationDegrees: number;
	scaleX: number;
	scaleY: number;
	opacity: number;
	/** When present, animates the axis and overrides the static offset. */
	xKeyframes?: SegmentPositionKeyframe[];
	yKeyframes?: SegmentPositionKeyframe[];
	/** When present, animates the opacity and overrides the static value. */
	opacityKeyframes?: SegmentPositionKeyframe[];
}

export function isIdentitySegmentTransform({
	transform,
}: {
	transform: SegmentTransform;
}): boolean {
	return (
		transform.x === 0 &&
		transform.y === 0 &&
		transform.rotationDegrees === 0 &&
		transform.scaleX === 1 &&
		transform.scaleY === 1 &&
		transform.opacity === 1 &&
		(transform.xKeyframes?.length ?? 0) === 0 &&
		(transform.yKeyframes?.length ?? 0) === 0 &&
		(transform.opacityKeyframes?.length ?? 0) === 0
	);
}

function chromaAlignedDimension({ value }: { value: number }): number {
	return Math.max(2, Math.ceil(value / 2) * 2);
}

/**
 * Piecewise-linear track value as an ffmpeg expression over `t` (source
 * seconds). Keyframe times are timeline seconds; at playback rate r the
 * source clock runs r× faster, so the expression samples at t/r.
 */
export function buildLinearTrackExpression({
	keyframes,
	playbackRate = 1,
}: {
	keyframes: SegmentPositionKeyframe[];
	playbackRate?: number;
}): string {
	if (keyframes.length === 0) return "0";
	if (keyframes.length === 1) return String(keyframes[0].value);
	const clock = playbackRate === 1 ? "t" : `(t/${playbackRate})`;
	const first = keyframes[0];
	const last = keyframes[keyframes.length - 1];
	const terms = [
		`lt(${clock}\\,${first.timeSeconds})*(${first.value})`,
		`gte(${clock}\\,${last.timeSeconds})*(${last.value})`,
	];
	for (let index = 0; index < keyframes.length - 1; index += 1) {
		const from = keyframes[index];
		const to = keyframes[index + 1];
		const span = to.timeSeconds - from.timeSeconds;
		if (span <= 0) continue;
		const slope = (to.value - from.value) / span;
		terms.push(
			`gte(${clock}\\,${from.timeSeconds})*lt(${clock}\\,${to.timeSeconds})*(${from.value}+${slope}*(${clock}-${from.timeSeconds}))`
		);
	}
	return terms.join("+");
}

/**
 * Builds the transform stages to append after the canvas fit filter, or ""
 * for the identity transform. `width`/`height` are the canvas (and final
 * output) dimensions the fitted input already has.
 */
export function buildSegmentTransformFilter({
	transform,
	width,
	height,
	playbackRate = 1,
	fps,
}: {
	transform: SegmentTransform;
	width: number;
	height: number;
	playbackRate?: number;
	/** The export's frame rate, which opacity keyframes are read on. */
	fps?: number;
}): string {
	if (isIdentitySegmentTransform({ transform })) return "";
	const stages: string[] = [];
	let currentWidth = width;
	let currentHeight = height;

	if (transform.scaleX !== 1 || transform.scaleY !== 1) {
		currentWidth = chromaAlignedDimension({ value: width * transform.scaleX });
		currentHeight = chromaAlignedDimension({
			value: height * transform.scaleY,
		});
		stages.push(`scale=${currentWidth}:${currentHeight}`);
	}

	if (transform.rotationDegrees !== 0) {
		// A square diagonal canvas holds the rotated content at any angle.
		const diagonal = Math.ceil(Math.hypot(currentWidth, currentHeight));
		const radians = (transform.rotationDegrees * Math.PI) / 180;
		stages.push(
			`rotate=${radians.toFixed(8)}:ow=${diagonal}:oh=${diagonal}:c=black`
		);
		currentWidth = diagonal;
		currentHeight = diagonal;
	}

	// Ensure the crop window (canvas size, shifted against the translation)
	// stays inside the frame across the whole animation range.
	const xTrack = transform.xKeyframes?.length ? transform.xKeyframes : null;
	const yTrack = transform.yKeyframes?.length ? transform.yKeyframes : null;
	const maxAbsX = xTrack
		? Math.max(...xTrack.map(({ value }) => Math.abs(value)))
		: Math.abs(transform.x);
	const maxAbsY = yTrack
		? Math.max(...yTrack.map(({ value }) => Math.abs(value)))
		: Math.abs(transform.y);
	const neededWidth = width + 2 * Math.ceil(maxAbsX);
	const neededHeight = height + 2 * Math.ceil(maxAbsY);
	const paddedWidth = Math.max(currentWidth, neededWidth);
	const paddedHeight = Math.max(currentHeight, neededHeight);
	if (paddedWidth !== currentWidth || paddedHeight !== currentHeight) {
		stages.push(
			`pad=${paddedWidth}:${paddedHeight}:(ow-iw)/2:(oh-ih)/2:color=black`
		);
		currentWidth = paddedWidth;
		currentHeight = paddedHeight;
	}

	const animated = xTrack !== null || yTrack !== null;
	if (currentWidth !== width || currentHeight !== height || animated) {
		// Content moved +x renders further right, so the crop window shifts left.
		const xOffset = xTrack
			? `(${buildLinearTrackExpression({ keyframes: xTrack, playbackRate })})`
			: null;
		const yOffset = yTrack
			? `(${buildLinearTrackExpression({ keyframes: yTrack, playbackRate })})`
			: null;
		const cropX =
			xOffset === null
				? String((currentWidth - width) / 2 - transform.x)
				: `(${currentWidth}-${width})/2-${xOffset}`;
		const cropY =
			yOffset === null
				? String((currentHeight - height) / 2 - transform.y)
				: `(${currentHeight}-${height})/2-${yOffset}`;
		stages.push(`crop=${width}:${height}:${cropX}:${cropY}`);
	}

	if (transform.opacityKeyframes?.length) {
		stages.push(
			buildOpacityTrackFilter({
				keyframes: transform.opacityKeyframes,
				playbackRate,
				fps,
			})
		);
	} else if (transform.opacity !== 1) {
		const alpha = clampOpacity({ value: transform.opacity });
		stages.push(`colorchannelmixer=rr=${alpha}:gg=${alpha}:bb=${alpha}`);
	}

	return stages.join(",");
}

function clampOpacity({ value }: { value: number }): number {
	return Math.min(1, Math.max(0, value));
}

/** Seconds and levels as ffmpeg takes them, without float noise. */
function tidy({ value }: { value: number }): number {
	return Number(value.toFixed(6));
}

/** The mixer a segment's opacity commands are addressed to. */
const OPACITY_MIXER = "colorchannelmixer@segment_opacity";

/**
 * Piecewise-linear opacity through the static opacity's own filter, so a
 * keyframed level and a static one give the same pixels. `sendcmd` sets the
 * mixer's three gains for every frame: the first keyframe's level before it,
 * the last one's after it. Keyframe times are timeline seconds; the chain
 * reads the source clock, which runs `playbackRate` times as fast.
 *
 * A frame takes the level of the output frame it is shown on, which is what
 * the preview draws. The export shows a source frame on the first output
 * frame at or after its time (`fps=…:round=up` where the segment is cut):
 * `ceil(T*rate)` here, less a millionth of a frame so that a time on the
 * grid stays on it. Read at the source frame's own time instead, a 29.97 fps
 * clip on a 30 fps timeline faded most of a frame late.
 *
 * The mixer is written before `sendcmd` although the picture reaches it
 * after. libavfilter runs, of the filters that are ready, the one it created
 * first, and a filter that hands on several frames at once (minterpolate, of
 * frame interpolation) would otherwise let `sendcmd` set the level of a later
 * frame before the mixer has drawn the earlier ones. The real-FFmpeg test of
 * this filter exports through minterpolate and fails if that ever changes.
 *
 * The level expressions hold no comma (no `lerp`, no `min`): `sendcmd` reads
 * one as the end of a command. One segment is filtered per ffmpeg run, so
 * the mixer's name and the labels are the graph's only ones.
 */
export function buildOpacityTrackFilter({
	keyframes,
	playbackRate = 1,
	fps,
}: {
	keyframes: SegmentPositionKeyframe[];
	playbackRate?: number;
	/** The export's frame rate. */
	fps: number | undefined;
}): string {
	if (fps === undefined || !Number.isFinite(fps) || fps <= 0) {
		throw new RangeError(
			"Opacity keyframes need the export's frame rate: fps must be a positive finite number"
		);
	}
	const levels = keyframes.map(({ timeSeconds, value }) => ({
		time: tidy({ value: timeSeconds * playbackRate }),
		level: tidy({ value: clampOpacity({ value }) }),
	}));
	const first = levels[0].level;
	const mixer = `${OPACITY_MIXER}=rr=${first}:gg=${first}:bb=${first}`;
	// Output frames per source second. TS and TE are the two ends, in source
	// seconds, of the stretch a command is given for.
	const frameRate = tidy({ value: fps / playbackRate });
	const shownAt = `ceil(T*${frameRate}-0.000001)/${frameRate}`;
	const commands: string[] = [];
	const setLevel = ({ when, level }: { when: string; level: string }) => {
		for (const gain of ["rr", "gg", "bb"]) {
			commands.push(`${when} ${OPACITY_MIXER} ${gain} ${level}`);
		}
	};
	for (let index = 0; index < levels.length - 1; index += 1) {
		const from = levels[index];
		const to = levels[index + 1];
		if (to.time <= from.time) continue;
		const change = tidy({ value: to.level - from.level });
		setLevel({
			when: `${from.time}-${to.time} [expr]`,
			level: `${from.level}+(${change})*(${shownAt}-TS)/(TE-TS)`,
		});
	}
	if (commands.length === 0) return mixer;
	const last = levels[levels.length - 1];
	setLevel({ when: `${last.time} [enter]`, level: String(last.level) });
	return [
		"null[opacity_in]",
		`[opacity_level]${mixer}[opacity_out]`,
		`[opacity_in]sendcmd=c='${commands.join(";")}'[opacity_level]`,
		"[opacity_out]null",
	].join(";");
}

/**
 * atempo only accepts factors in [0.5, 2] per stage; chain stages until the
 * remaining factor fits. Returns null at rate 1 (no audio filter needed).
 */
export function buildAtempoChain({ rate }: { rate: number }): string | null {
	if (rate === 1) return null;
	const stages: number[] = [];
	let remaining = rate;
	while (remaining > 2) {
		stages.push(2);
		remaining /= 2;
	}
	while (remaining < 0.5) {
		stages.push(0.5);
		remaining *= 2;
	}
	stages.push(remaining);
	return stages.map((stage) => `atempo=${stage}`).join(",");
}
