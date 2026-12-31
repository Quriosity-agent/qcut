import type { videoFitBox } from "./video-fit-box";

/**
 * Media element transform → ffmpeg filter chain for the segment export
 * pipeline. Mirrors the preview's application order (crop and flip in the
 * picture's own frame, then scale, then rotate, then translate; opacity
 * last) so exports match what the editor shows.
 * Static sizes are computed numerically in TS; linear position keyframes
 * (L4) become time-varying crop expressions with `\,`-escaped commas. The
 * pipeline composites segments over an opaque black canvas, so opacity is
 * premultiplied against black via colorchannelmixer; linear opacity keyframes
 * drive that same filter frame by frame, in a stage of their own that the
 * segment encode places once the frames are complete
 * (`buildOpacityTrackFilter`). Rotation is degrees, screen-clockwise positive
 * (ffmpeg rotate's own convention, same as the editor's element rotation).
 */

/**
 * One linear keyframe in TIMELINE seconds. The value is canvas pixels on a
 * position track and 0–1 on the opacity track.
 */
export interface SegmentPositionKeyframe {
	timeSeconds: number;
	value: number;
}

/** What is cut away from each side of the picture, as a fraction of the canvas. */
export interface SegmentCrop {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

export interface SegmentTransform {
	x: number;
	y: number;
	rotationDegrees: number;
	scaleX: number;
	scaleY: number;
	opacity: number;
	/**
	 * Mirrors the picture about the canvas's centre, in the picture's own
	 * frame: before it is scaled, turned and moved.
	 */
	flipHorizontal?: boolean;
	flipVertical?: boolean;
	/** Cut from the canvas-sized picture before it is flipped; black is left there. */
	crop?: SegmentCrop;
	/** When present, animates the axis and overrides the static offset. */
	xKeyframes?: SegmentPositionKeyframe[];
	yKeyframes?: SegmentPositionKeyframe[];
	/**
	 * When present, animates the opacity and overrides the static value. Not
	 * drawn by `buildSegmentTransformFilter`: see `buildOpacityTrackFilter`.
	 */
	opacityKeyframes?: SegmentPositionKeyframe[];
}

/**
 * A crop as the preview draws it (`clampMediaCrop` in the editor): each side
 * between 0 and 0.95, and two facing sides leaving 2% of the picture at
 * least. Undefined when nothing is cut.
 */
export function clampSegmentCrop({
	crop,
}: {
	crop: unknown;
}): SegmentCrop | undefined {
	if (typeof crop !== "object" || crop === null) return undefined;
	const side = (name: keyof SegmentCrop) => {
		const value = (crop as Partial<Record<keyof SegmentCrop, unknown>>)[name];
		return typeof value === "number" && Number.isFinite(value)
			? Math.min(0.95, Math.max(0, value))
			: 0;
	};
	const next = {
		top: side("top"),
		right: side("right"),
		bottom: side("bottom"),
		left: side("left"),
	};
	if (next.left + next.right >= 0.99) {
		const factor = 0.98 / (next.left + next.right);
		next.left *= factor;
		next.right *= factor;
	}
	if (next.top + next.bottom >= 0.99) {
		const factor = 0.98 / (next.top + next.bottom);
		next.top *= factor;
		next.bottom *= factor;
	}
	return Object.values(next).some((inset) => inset !== 0) ? next : undefined;
}

/**
 * The crop as two stages on the canvas-sized picture: the kept rectangle
 * cut out, and put back where it was on black. Its edges land on even
 * pixels, which every chroma layout the pipeline meets can be cut on, so an
 * edge is at most a pixel from where the preview's lies.
 */
function buildCropStages({
	crop,
	width,
	height,
}: {
	crop: SegmentCrop | undefined;
	width: number;
	height: number;
}): string[] {
	if (!crop) return [];
	const evenPixels = (value: number) => Math.round(value / 2) * 2;
	const left = evenPixels(width * crop.left);
	const top = evenPixels(height * crop.top);
	const keptWidth = Math.max(2, width - left - evenPixels(width * crop.right));
	const keptHeight = Math.max(
		2,
		height - top - evenPixels(height * crop.bottom)
	);
	if (keptWidth === width && keptHeight === height) return [];
	return [
		`crop=${keptWidth}:${keptHeight}:${left}:${top}`,
		`pad=${width}:${height}:${left}:${top}:color=black`,
	];
}

export function isIdentitySegmentTransform({
	transform,
}: {
	transform: SegmentTransform;
}): boolean {
	return (
		!transform.flipHorizontal &&
		!transform.flipVertical &&
		transform.crop === undefined &&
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
 * when there is nothing to draw here: the identity transform, or one whose
 * only change is an opacity track. `width`/`height` are the canvas (and
 * final output) dimensions the fitted input already has.
 */
export function buildSegmentTransformFilter({
	transform,
	width,
	height,
	playbackRate = 1,
	fitBox,
}: {
	transform: SegmentTransform;
	width: number;
	height: number;
	playbackRate?: number;
	fitBox?: ReturnType<typeof videoFitBox>;
}): string {
	if (isIdentitySegmentTransform({ transform })) return "";
	const localWidth = fitBox?.width ?? width;
	const localHeight = fitBox?.height ?? height;
	const stages: string[] = [
		...buildCropStages({
			crop: transform.crop,
			width: localWidth,
			height: localHeight,
		}),
		...(transform.flipHorizontal ? ["hflip"] : []),
		...(transform.flipVertical ? ["vflip"] : []),
	];
	let currentWidth = localWidth;
	let currentHeight = localHeight;

	if (transform.scaleX !== 1 || transform.scaleY !== 1) {
		currentWidth = chromaAlignedDimension({
			value: localWidth * transform.scaleX,
		});
		currentHeight = chromaAlignedDimension({
			value: localHeight * transform.scaleY,
		});
		stages.push(`scale=${currentWidth}:${currentHeight}`);
	}

	if (fitBox?.transpose) {
		stages.push(`transpose=${fitBox.transpose}`);
		[currentWidth, currentHeight] = [currentHeight, currentWidth];
	} else if (transform.rotationDegrees !== 0) {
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

	// An opacity track stands in for the static level and is drawn later, on
	// the finished frames.
	if (!transform.opacityKeyframes?.length && transform.opacity !== 1) {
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

interface OpacityLevel {
	time: number;
	level: number;
}

/** The track's level at `time`: held before the first keyframe and after the last. */
function opacityLevelAt({
	levels,
	time,
}: {
	levels: OpacityLevel[];
	time: number;
}): number {
	if (time <= levels[0].time) return levels[0].level;
	for (let index = 0; index < levels.length - 1; index += 1) {
		const from = levels[index];
		const to = levels[index + 1];
		if (time >= to.time) continue;
		return (
			from.level +
			((to.level - from.level) * (time - from.time)) / (to.time - from.time)
		);
	}
	return levels[levels.length - 1].level;
}

/**
 * Piecewise-linear opacity for a segment whose frames are complete: every
 * output frame, on the export's own clock, takes the level its time falls
 * on, which is what the preview draws. `keyframes` are in time order, in
 * seconds from the segment's first frame.
 *
 * The stage belongs after the segment is cut to the export's frames (`tpad`,
 * `fps`, `trim` in the segment encode), not with the transform, which reads
 * the source's frames: a source frame the export shows more than once (a
 * still, a held frame of a screen recording, the last frame of a source that
 * ends early, the one a 29.97 fps clip repeats on a 30 fps timeline) is one
 * frame there and would keep one level while the fade moves on.
 *
 * It drives the static opacity's own filter, so a keyframed level and a
 * static one give the same pixels: `sendcmd` sets the mixer's three gains on
 * every frame of a stretch between two keyframes, and once at the last one.
 * A frame's stretch and its level are read from the same time, so a level
 * never runs past a keyframe.
 *
 * The mixer is written before `sendcmd` although the picture reaches it
 * after. libavfilter runs, of the filters that are ready, the one it created
 * first, and behind a filter that hands on several frames at once
 * (minterpolate) `sendcmd` would otherwise set the level of a later frame
 * before the mixer has drawn the earlier ones. Nothing ahead of the stage
 * does that where the segment encode puts it; the order keeps the stage
 * right wherever it stands, and the real-FFmpeg test of this filter fails if
 * libavfilter ever changes it.
 *
 * The level expressions hold no comma (no `lerp`, no `min`): `sendcmd` reads
 * one as the end of a command. One segment is filtered per ffmpeg run, so
 * the mixer's name and the labels are the graph's only ones.
 */
export function buildOpacityTrackFilter({
	keyframes,
}: {
	keyframes: SegmentPositionKeyframe[];
}): string {
	const levels: OpacityLevel[] = keyframes.map(({ timeSeconds, value }) => ({
		time: tidy({ value: timeSeconds }),
		level: tidy({ value: clampOpacity({ value }) }),
	}));
	// Until the first command, which is at once when a keyframe lies before
	// the first frame.
	const first = tidy({ value: opacityLevelAt({ levels, time: 0 }) });
	const mixer = `${OPACITY_MIXER}=rr=${first}:gg=${first}:bb=${first}`;
	const commands: string[] = [];
	const setLevel = ({ when, level }: { when: string; level: string }) => {
		for (const gain of ["rr", "gg", "bb"]) {
			commands.push(`${when} ${OPACITY_MIXER} ${gain} ${level}`);
		}
	};
	for (let index = 0; index < levels.length - 1; index += 1) {
		const from = levels[index];
		const to = levels[index + 1];
		const length = tidy({ value: to.time - from.time });
		if (length <= 0 || to.time <= 0) continue;
		const change = tidy({ value: to.level - from.level });
		// Seconds into the stretch; it may have begun before the first frame.
		const elapsed =
			from.time === 0
				? "T"
				: from.time > 0
					? `(T-${from.time})`
					: `(T+${-from.time})`;
		setLevel({
			when: `${Math.max(0, from.time)}-${to.time} [expr]`,
			level: `${from.level}+(${change})*${elapsed}/${length}`,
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
