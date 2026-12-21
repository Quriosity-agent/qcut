import type { VideoMask } from "./types";

// Keep the extra raster bounded to 512 pixels per side for very wide blurs.
const MAX_RASTER_SIGMA = 128;

function rasterAxis({ size, feather }: { size: number; feather: number }) {
	// The preview uses feGaussianBlur(feather * 50) in a 100 x 100 viewBox.
	const pixels = Math.max(
		1,
		Math.min(size, Math.floor((2 * MAX_RASTER_SIGMA) / feather))
	);
	const sigma = Math.min(MAX_RASTER_SIGMA, (pixels * feather) / 2);
	const pad = Math.ceil(4 * sigma);
	return { pixels, sigma, pad, padded: pixels + 2 * pad };
}

export function buildStaticGradeMask({
	masks,
	invert,
	width,
	height,
	coverage,
}: {
	masks: VideoMask[];
	invert: boolean;
	width: number;
	height: number;
	coverage: (params: {
		mask: VideoMask;
		pointX: string;
		pointY: string;
	}) => string;
}): string | undefined {
	const [mask] = masks;
	if (
		masks.length !== 1 ||
		!mask ||
		mask.enabled === false ||
		mask.sourceMediaId ||
		(mask.type !== "ellipse" && mask.type !== "rectangle") ||
		!Number.isFinite(mask.feather) ||
		mask.feather <= 0 ||
		Object.values(mask.keyframes ?? {}).some((frames) => frames?.length)
	)
		return;

	const x = rasterAxis({ size: width, feather: mask.feather });
	const y = rasterAxis({ size: height, feather: mask.feather });
	const resize =
		x.pixels === width && y.pixels === height
			? ""
			: `,scale=${width}:${height}`;
	const hard = { ...mask, feather: 0, invert: false, opacity: 1 };
	// SVG filters default to a region extending 10% beyond each side of the shape.
	const expansion = 2 * (mask.expansion ?? 0);
	const region: VideoMask = {
		...hard,
		type: "rectangle",
		roundness: 0,
		expansion: 0,
		width: Math.max(0.001, mask.width + expansion) * 1.2,
		height: Math.max(0.001, mask.height + expansion) * 1.2,
	};
	// gblur extends its border pixels. Include out-of-frame geometry before
	// blurring, then crop to the viewport and clip to the SVG filter region.
	const shape = coverage({
		mask: hard,
		pointX: `(X+0.5-${x.pad})/${x.pixels}`,
		pointY: `(Y+0.5-${y.pad})/${y.pixels}`,
	});
	const clip = coverage({
		mask: region,
		pointX: "(X+0.5)/W",
		pointY: "(Y+0.5)/H",
	});
	const blurred = `lum(X,Y)*(${clip})`;
	const weighted = `(${mask.invert ? `255-(${blurred})` : blurred})*${mask.opacity ?? 1}`;
	const alpha = invert ? `255-(${weighted})` : weighted;

	// maskedmerge holds the single mask frame for the whole segment.
	return (
		`nullsrc=s=${x.padded}x${y.padded}:r=1:d=1,format=gray,` +
		`geq=lum='255*(${shape})',gblur=sigma=${x.sigma}:sigmaV=${y.sigma}:steps=6,` +
		`crop=${x.pixels}:${y.pixels}:${x.pad}:${y.pad},` +
		`geq=lum='${alpha}':interpolation=nearest${resize},format=gbrap`
	);
}
