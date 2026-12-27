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
