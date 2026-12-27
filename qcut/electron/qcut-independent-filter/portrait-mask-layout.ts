// The static filter model set ends at 256. The dynamic effect model can
// keep the aligned aspect up to the renderer's texture edge limit.
export function portraitMaskLimit({
	portraitEffect,
}: {
	portraitEffect: boolean;
}) {
	return portraitEffect ? 4096 : 256;
}

export function portraitMaskEdge({
	small,
	large,
	portraitEffect,
}: {
	small: number;
	large: number;
	portraitEffect: boolean;
}) {
	const target = Math.floor((128 * large) / small);
	return Math.min(
		portraitMaskLimit({ portraitEffect }),
		16 * Math.round(target / 16)
	);
}

export const PORTRAIT_REGION_BYTES = 8;

export function decodePortraitRegion({
	bytes,
	width,
	height,
}: {
	bytes: Buffer;
	width: number;
	height: number;
}) {
	if (bytes.length !== PORTRAIT_REGION_BYTES)
		throw new Error("Incomplete portrait region.");
	const left = bytes.readUInt16LE(0);
	const top = bytes.readUInt16LE(2);
	const right = bytes.readUInt16LE(4);
	const bottom = bytes.readUInt16LE(6);
	if (left === 0 && top === 0 && right === 0 && bottom === 0) return null;
	if (left >= right || top >= bottom || right > width || bottom > height) {
		throw new Error("Invalid portrait region.");
	}
	return { left, top, right, bottom };
}
