/**
 * A media clip's crop as the editor API takes it, checked the same way by
 * the CLI before an apply and by the editor before it stores one.
 *
 * A side is the fraction of the canvas cut from it. The limits are the ones
 * the preview draws by (`clampMediaCrop` in the editor): a side up to 0.95,
 * two facing sides under 0.99 together. A value the preview would have to
 * change is refused rather than stored changed, so what was asked for is
 * what reads back.
 *
 * @module electron/types/media-crop
 */

export const MEDIA_CROP_SIDES = ["top", "right", "bottom", "left"] as const;

export type MediaCropSide = (typeof MEDIA_CROP_SIDES)[number];

/** What is wrong with `crop`, or undefined when a clip can take it. */
export function mediaCropProblem({
	crop,
}: {
	crop: unknown;
}): string | undefined {
	if (crop === undefined) return undefined;
	if (typeof crop !== "object" || crop === null || Array.isArray(crop)) {
		return "crop must be an object with top, right, bottom, left";
	}
	const sides = crop as Record<string, unknown>;
	for (const key of Object.keys(sides)) {
		if (!MEDIA_CROP_SIDES.includes(key as MediaCropSide)) {
			return `crop has no side '${key}': top, right, bottom, left`;
		}
	}
	for (const side of MEDIA_CROP_SIDES) {
		const value = sides[side];
		if (value === undefined) continue;
		if (typeof value !== "number" || !Number.isFinite(value)) {
			return `crop.${side} must be a finite number`;
		}
		if (value < 0 || value > 0.95) {
			return `crop.${side} must be between 0 and 0.95`;
		}
	}
	const sum = ({
		first,
		second,
	}: {
		first: MediaCropSide;
		second: MediaCropSide;
	}) => Number(sides[first] ?? 0) + Number(sides[second] ?? 0);
	if (
		sum({ first: "left", second: "right" }) >= 0.99 ||
		sum({ first: "top", second: "bottom" }) >= 0.99
	) {
		return "crop must leave some of the picture: two facing sides add up to under 0.99";
	}
	return undefined;
}

/**
 * `crop` with every side given: a side that is left out is not cut. Throws
 * what `mediaCropProblem` finds.
 */
export function readMediaCrop({
	crop,
}: {
	crop: unknown;
}): Record<MediaCropSide, number> {
	const problem = mediaCropProblem({ crop });
	if (problem) throw new Error(problem);
	const sides = (crop ?? {}) as Partial<Record<MediaCropSide, number>>;
	return {
		top: sides.top ?? 0,
		right: sides.right ?? 0,
		bottom: sides.bottom ?? 0,
		left: sides.left ?? 0,
	};
}
