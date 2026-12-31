/** Size the local cover box before applying a static quarter-turn around its center.
 * Keep a rotating animation's frame continuous as it passes through 90 degrees.
 */
export function videoFitBox({
	width,
	height,
	rotation = 0,
	fitMode = "cover",
	animatedRotation = false,
}: {
	width: number;
	height: number;
	rotation?: number;
	fitMode?: "cover" | "contain" | "fill";
	animatedRotation?: boolean;
}) {
	const swap =
		fitMode === "cover" && !animatedRotation && Math.abs(rotation % 180) === 90;
	const direction = ((rotation % 360) + 360) % 360 === 90 ? "clock" : "cclock";
	const boxWidth = swap ? height : width;
	const boxHeight = swap ? width : height;
	return {
		x: (width - boxWidth) / 2,
		y: (height - boxHeight) / 2,
		width: boxWidth,
		height: boxHeight,
		transpose: swap ? direction : null,
	} as const;
}
