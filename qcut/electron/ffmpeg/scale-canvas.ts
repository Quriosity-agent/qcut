interface ScaleCanvasOptions {
	peakWidth: number;
	peakHeight: number;
	animationInType?: string;
	animationOutType?: string;
	pulseAmplitude: number;
}

// FFmpeg 9 rejects varying frame sizes at rotate, transpose and geq.
// Keep the moving layer centered and transparent up to its largest scale.
export function buildScaleCanvasFilter({
	peakWidth,
	peakHeight,
	animationInType,
	animationOutType,
	pulseAmplitude,
}: ScaleCanvasOptions): string {
	const maximumScale =
		(animationInType === "zoom-out" ? 1.3 : 1) *
		(animationOutType === "zoom-out" ? 1.3 : 1) *
		(1 + pulseAmplitude);
	const width = Math.max(2, Math.ceil(peakWidth * maximumScale));
	const height = Math.max(2, Math.ceil(peakHeight * maximumScale));
	return (
		`format=rgba,pad=w=${width}:h=${height}:` +
		"x=(ow-iw)/2:y=(oh-ih)/2:color=black@0:eval=frame"
	);
}
