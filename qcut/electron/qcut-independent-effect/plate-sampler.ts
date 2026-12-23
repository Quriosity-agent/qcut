import { wipeFlag } from "./plate-treatment.js";
import {
	plateTransform,
	type PlatePlacement,
	type PlateLayout,
} from "./plate-layout.js";
import { applyPlateMatte, type PlateMatte } from "./plate-matte.js";
interface PlateDimensions {
	width: number;
	height: number;
	textureWidth: number;
	textureHeight: number;
	packed: boolean;
	fit?: boolean;
	zoom?: number;
	layout?: PlateLayout;
	kind?: string;
	placements?: readonly PlatePlacement[];
	matte?: PlateMatte;
	precompose?: boolean;
	layerZoom?: boolean;
	flipY?: boolean;
	channelGain?: number;
}

function samplingAxis({
	size,
	source,
	scale,
	indexed = true,
	shift = 0,
	edge = "clamp",
}: {
	size: number;
	source: number;
	scale: number;
	indexed?: boolean;
	shift?: number;
	edge?: "clamp" | "transparent" | "repeat";
}) {
	const taps: number[] = [];
	const first = new Uint32Array(size);
	const second = new Uint32Array(size);
	const blend = new Uint16Array(size);
	const indices = new Int32Array(source).fill(-1);
	const add = ({ pixel }: { pixel: number }) => {
		if (!indexed) return pixel;
		if (indices[pixel] < 0) {
			indices[pixel] = taps.length;
			taps.push(pixel);
		}
		return indices[pixel];
	};
	for (let i = 0; i < size; i++) {
		let coordinate =
			(i + 0.5 - size * 0.5) * scale + (source - 1) * 0.5 + shift;
		// Snowfall wraps UVs before sampling a clamp-to-edge texture.
		if (edge === "repeat")
			coordinate = ((((coordinate + 0.5) % source) + source) % source) - 0.5;
		if (
			edge === "transparent" &&
			(coordinate < -0.5 || coordinate > source - 0.5)
		) {
			blend[i] = 257;
			continue;
		}
		const fixed = Math.round(
			Math.max(0, Math.min(source - 1, coordinate)) * 256
		);
		const lo = Math.floor(fixed / 256);
		first[i] = add({ pixel: lo });
		second[i] = add({ pixel: Math.min(lo + 1, source - 1) });
		blend[i] = fixed % 256;
	}
	return { taps, first, second, blend };
}

function planeAxis({
	coordinates,
	extent,
}: {
	coordinates: number[];
	extent: number;
}) {
	const first = new Uint32Array(coordinates.length);
	const next = new Uint32Array(coordinates.length);
	const fraction = new Uint16Array(coordinates.length);
	for (let i = 0; i < coordinates.length; i++) {
		const fixed = Math.round(
			Math.max(0, Math.min(extent - 1, Math.fround(coordinates[i]))) * 256
		);
		first[i] = Math.floor(fixed / 256);
		next[i] = Math.min(extent - 1, first[i] + 1);
		fraction[i] = fixed % 256;
	}
	return { first, next, fraction };
}

function platePlane({
	xs,
	ys,
	logicalWidth,
	textureWidth,
	textureHeight,
	offset,
	alpha,
}: {
	xs: number[];
	ys: number[];
	logicalWidth: number;
	textureWidth: number;
	textureHeight: number;
	offset: number;
	alpha: boolean;
}) {
	const area = textureWidth * textureHeight;
	const chromaWidth = textureWidth / 2;
	// The native plate mesh subtracts the horizontal UV once on each plane.
	const phase = xs.map((x) => (x + 0.5) / logicalWidth);
	const luma = planeAxis({
		coordinates: xs.map((x, i) => x + offset - phase[i]),
		extent: textureWidth,
	});
	const u = planeAxis({
		coordinates: xs.map((x, i) => (x + offset) * 0.5 - 0.25 - phase[i]),
		extent: chromaWidth,
	});
	const v = planeAxis({
		coordinates: ys.map((y) => y * 0.5 - 0.25),
		extent: textureHeight / 2,
	});
	return ({ yuv, bitmap }: { yuv: Uint8Array; bitmap: Uint8ClampedArray }) => {
		const shift = area / 4;

		for (let row = 0; row < ys.length; row++) {
			const base = ys[row] * textureWidth;
			const top = area + v.first[row] * chromaWidth;
			const bottom = area + v.next[row] * chromaWidth;
			const dy = v.fraction[row];
			for (let x = 0; x < xs.length; x++) {
				const dst = (row * xs.length + x) * 4;
				const fx = luma.fraction[x];
				const y =
					(Math.round(
						(yuv[base + luma.first[x]] * (256 - fx) +
							yuv[base + luma.next[x]] * fx) /
							16
					) /
						16 -
						16) *
					1.164;
				const dx = u.fraction[x];
				const left = u.first[x],
					right = u.next[x];
				const a = top + left,
					b = top + right,
					c = bottom + left,
					d = bottom + right;
				const u0 = yuv[a] * (256 - dx) + yuv[b] * dx;
				const u1 = yuv[c] * (256 - dx) + yuv[d] * dx;
				const v0 = yuv[a + shift] * (256 - dx) + yuv[b + shift] * dx;
				const v1 = yuv[c + shift] * (256 - dx) + yuv[d + shift] * dx;
				const cb = Math.round((u0 * (256 - dy) + u1 * dy) / 4096) / 16 - 127.5;
				const cr = Math.round((v0 * (256 - dy) + v1 * dy) / 4096) / 16 - 127.5;
				if (alpha) {
					bitmap[dst + 3] =
						y + ((2.017 - 0.392) * cb + (1.596 - 0.813) * cr) / 3;
				} else {
					bitmap[dst] = y + 1.596 * cr;
					bitmap[dst + 1] = y - 0.392 * cb - 0.813 * cr;
					bitmap[dst + 2] = y + 2.017 * cb;
					bitmap[dst + 3] = 255;
				}
			}
		}
	};
}

export function createPlateSampler({
	width,
	height,
	textureWidth,
	textureHeight,
	packed,
	fit = false,
	zoom = 1,
	precompose = false,
	layerZoom = false,
	flipY = false,
	channelGain = 1,
	layout,
	kind,
	placements,
	matte,
}: PlateDimensions) {
	if (
		![width, height, textureWidth, textureHeight].every(
			(x) => Number.isSafeInteger(x) && x > 0 && x <= 16384
		) ||
		!Number.isFinite(zoom) ||
		zoom < (layout === "frame" ? 0 : 1) ||
		textureWidth % 2 ||
		textureHeight % 2 ||
		width * height > 4096 ** 2 ||
		textureWidth * textureHeight > 4096 ** 2
	)
		throw new RangeError("Invalid plate or target dimensions for YUV420p.");
	const logicalWidth = packed ? textureWidth / 2 : textureWidth;
	const { step, shiftX, shiftY, edge } = plateTransform({
		placements,
		width,
		height,
		scale: (fit ? Math.max : Math.min)(
			logicalWidth / width,
			textureHeight / height
		),
		zoom,
		layout,
	});
	const columns = samplingAxis({
		size: width,
		source: logicalWidth,
		scale: step,
		shift: shiftX,
		edge,
	});
	const rows = samplingAxis({
		size: height,
		source: textureHeight,
		scale: step,
		shift: shiftY,
		edge,
	});
	if (flipY) {
		rows.first.reverse();
		rows.second.reverse();
		rows.blend.reverse();
	}
	// Only convert source texels touched by the final bilinear sampling pass.
	const common = {
		xs: columns.taps,
		ys: rows.taps,
		logicalWidth,
		textureWidth,
		textureHeight,
	};
	const color = platePlane({
		...common,
		offset: textureWidth - logicalWidth,
		alpha: false,
	});
	const opacity = packed
		? platePlane({ ...common, offset: 0, alpha: true })
		: undefined;
	const stride = columns.taps.length * 4;
	// The 101% layer transform samples an already cropped, quantized image.
	const flag = kind === "red-flag";
	const transform =
		flag || precompose || layerZoom
			? {
					columns: samplingAxis({
						size: width,
						source: width,
						scale: flag ? 1 : 1 / 1.01,
						indexed: false,
					}),
					rows: samplingAxis({
						size: height,
						source: height,
						scale: flag ? 1 / 1.12187512187512 : 1 / 1.01,
						shift: flag
							? (height * ((360 - 356.952392578125) / 720)) / 1.12187512187512
							: 0,
						indexed: false,
					}),
				}
			: undefined;
	const bitmap = new Uint8ClampedArray(stride * rows.taps.length);
	return ({ yuv }: { yuv: Uint8Array }): Uint8Array => {
		if (yuv.byteLength !== textureWidth * textureHeight * 1.5)
			throw new RangeError("Expected one complete YUV420p plate frame.");
		color({ yuv, bitmap });
		opacity?.({ yuv, bitmap });
		const frame = resample({ width, height, columns, rows, stride, bitmap });
		if (channelGain !== 1) {
			const channels = new Uint8ClampedArray(frame.buffer);
			for (let i = 0; i < channels.length; i++) channels[i] *= channelGain;
		}
		if (kind === "holiday-flag") wipeFlag({ frame, width, height });
		if (matte) applyPlateMatte({ frame, width, height, matte });
		if (!transform) return frame;
		return resample({
			...transform,
			width,
			height,
			stride: width * 4,
			bitmap: frame,
		});
	};
}
function resample({
	width,
	height,
	columns,
	rows,
	stride,
	bitmap,
}: {
	width: number;
	height: number;
	columns: ReturnType<typeof samplingAxis>;
	rows: ReturnType<typeof samplingAxis>;
	stride: number;
	bitmap: Uint8Array | Uint8ClampedArray;
}) {
	const frame = new Uint8Array(width * height * 4);
	let pixel = 0;
	for (let y = 0; y < height; y++) {
		const top = rows.first[y] * stride,
			bottom = rows.second[y] * stride;
		const dy = rows.blend[y];
		for (let x = 0; x < width; x++) {
			const left = columns.first[x] * 4,
				right = columns.second[x] * 4,
				dx = columns.blend[x];
			// A weight beyond the fixed-point interval marks a texel outside the matte.
			if (dx > 256 || dy > 256) {
				pixel += 4;
				continue;
			}
			for (let c = 0; c < 4; c++) {
				const upper =
					bitmap[top + left + c] * (256 - dx) + bitmap[top + right + c] * dx;
				const lower =
					bitmap[bottom + left + c] * (256 - dx) +
					bitmap[bottom + right + c] * dx;
				// The texture unit rounds to 1/16 of a byte before UNORM8.
				const weighted = upper * (256 - dy) + lower * dy;
				frame[pixel++] = Math.round(Math.round(weighted / 4096) / 16);
			}
		}
	}
	return frame;
}

export function rescalePlate({
	bitmap,
	textureWidth,
	textureHeight,
	width,
	height,
	scale,
}: {
	bitmap: Uint8Array;
	textureWidth: number;
	textureHeight: number;
	width: number;
	height: number;
	scale: number;
}) {
	const axis = ({ source, size }: { source: number; size: number }) =>
		samplingAxis({
			size,
			source,
			scale: source / size / scale,
			indexed: false,
			edge: "transparent",
		});
	return resample({
		width,
		height,
		stride: textureWidth * 4,
		bitmap,
		columns: axis({ size: width, source: textureWidth }),
		rows: axis({ size: height, source: textureHeight }),
	});
}
