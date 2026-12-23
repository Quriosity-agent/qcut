import type { SequencePreset } from "./sequence-presets.js";

export function selectSequenceTexture({
	profile,
	width,
	height,
}: {
	profile: SequencePreset;
	width: number;
	height: number;
}): SequencePreset {
	const variant = profile.variants?.find(
		({ minimumAspect }) => width / height > minimumAspect
	);
	if (variant) return { ...profile, ...variant };
	const { portrait } = profile;
	// Each variant is compared against the default square aspect.
	return portrait && width / height < (1 + portrait.aspect) / 2
		? { ...profile, ...portrait }
		: profile;
}

function bezierTime({ fraction }: { fraction: number }) {
	const rest = 1 - fraction;
	return (
		3 * fraction * rest * (rest * 0.166666667 + fraction * 0.833333333) +
		fraction ** 3
	);
}

function keyframeTime({
	seek,
	fps,
	keyframes,
}: {
	seek: number;
	fps: number;
	keyframes: NonNullable<SequencePreset["keyframes"]>;
}) {
	const progress =
		((seek % keyframes.period) + (keyframes.offset ?? 0)) / keyframes.duration;
	let lo = 0;
	let hi = 1;
	// Even linear AE keys use ten bisections. Exact interpolation changes half-frame ties.
	for (let i = 0; i < 10; i++) {
		const mid = (lo + hi) / 2;
		if (bezierTime({ fraction: mid }) > progress) hi = mid;
		else lo = mid;
	}
	return (
		bezierTime({ fraction: (lo + hi) / 2 }) * keyframes.duration + 0.5 / fps
	);
}

export function sequenceFrameIndex({
	profile,
	startOffset = 0,
	seconds,
	value,
	duration,
}: {
	profile: Pick<
		SequencePreset,
		| "fps"
		| "frames"
		| "initialSpeed"
		| "repeatAt"
		| "stretch"
		| "hold"
		| "integerFps"
		| "keyframes"
	>;
	seconds: number;
	duration?: number;
	value?: number;
	startOffset?: number;
}) {
	if (
		!Number.isFinite(startOffset) ||
		startOffset < 0 ||
		!Number.isFinite(seconds) ||
		seconds < 0 ||
		(duration !== undefined && (!Number.isFinite(duration) || duration <= 0)) ||
		(value !== undefined && (!Number.isFinite(value) || value < 0 || value > 1))
	)
		throw new RangeError("Invalid sequence clock.");
	const count = profile.frames + Number(profile.repeatAt !== undefined);
	const speed =
		value === undefined
			? (profile.initialSpeed ?? 1)
			: 0.5 + 1.5 * Math.fround(value);
	// Some packages update the integer atlas frame rate instead of scaling seek time.
	const fps = profile.integerFps
		? Math.trunc(profile.fps * speed)
		: profile.fps;
	// The duration is stored at single precision. Multiplying by fps directly changes boundary frames.
	const sourceDuration = Math.fround(count / fps);
	const stretch = profile.stretch
		? count / fps / Math.max(duration ?? 3, 3)
		: 1;
	const seek =
		startOffset +
		(Math.round(seconds * 1e6) / 1e6) * (profile.integerFps ? 1 : speed);
	// Stretched atlases scale the single-precision seek time before indexing.
	const local = profile.keyframes
		? keyframeTime({ seek, fps, keyframes: profile.keyframes })
		: profile.stretch
			? Math.fround(seek)
			: seek;
	const selected = Math.floor(
		(local * stretch * count) / sourceDuration + 1e-6
	);
	const index = profile.hold ? Math.min(count - 1, selected) : selected % count;
	return profile.repeatAt !== undefined && index > profile.repeatAt
		? index - 1
		: index;
}

function axis({
	size,
	texels,
	span,
	stride,
	origin = 0.5,
	offset = 0,
}: {
	size: number;
	texels: number;
	span: number;
	stride: number;
	origin?: number;
	offset?: number;
}) {
	const first = new Int32Array(size);
	const last = new Int32Array(size);
	const weight = new Uint16Array(size);
	for (let n = 0; n < size; n++) {
		const coord =
			(n + 0.5 - size * origin + size * offset) * span + texels * origin - 0.5;
		const start = Math.floor(coord);
		first[n] = Math.max(0, Math.min(texels - 1, start)) * stride;
		last[n] = Math.max(0, Math.min(texels - 1, start + 1)) * stride;
		weight[n] = Math.round((coord - start) * 256);
	}
	return { first, last, weight };
}

function outsideSprite({
	x,
	y,
	width,
	height,
	span,
	columns,
	rows,
	offset,
}: {
	x: number;
	y: number;
	width: number;
	height: number;
	span: number;
	columns: number;
	rows: number;
	offset: number;
}) {
	const u = (x + 0.5 - width / 2) * span;
	const v = (y + 0.5 - height / 2 + (height * offset) / 2) * span;
	return u < -columns / 2 || u >= columns / 2 || v < -rows / 2 || v >= rows / 2;
}
export function createSequenceBlend({
	profile,
	width,
	height,
	secondaryValue = 1,
	hue = 1,
	zoom = 1,
}: {
	profile: Pick<
		SequencePreset,
		| "textureWidth"
		| "textureHeight"
		| "layoutWidth"
		| "layoutHeight"
		| "blend"
		| "flipY"
		| "rotate"
		| "counterClockwise"
		| "stretchTexture"
		| "alphaFirst"
		| "anchor"
		| "opacitySquared"
		| "landscape"
		| "poses"
		| "ripple"
	>;
	width: number;
	height: number;
	secondaryValue?: number;
	hue?: number;
	zoom?: number;
}) {
	if (!Number.isFinite(zoom) || zoom < 0 || zoom > 2)
		throw new RangeError("Invalid sequence zoom.");
	if (!Number.isFinite(hue) || hue < 0 || hue > 1)
		throw new RangeError("Invalid sequence hue.");
	if (
		!Number.isFinite(secondaryValue) ||
		secondaryValue < 0 ||
		secondaryValue > 1
	)
		throw new RangeError("Invalid sequence opacity.");
	const {
		textureWidth,
		textureHeight,
		layoutWidth = textureWidth,
		layoutHeight = textureHeight,
		blend,
	} = profile;
	const rotate =
		profile.rotate === "portrait"
			? height > width
			: profile.rotate === "landscape" && width > height;
	const drawWidth = rotate ? layoutHeight : layoutWidth;
	const drawHeight = rotate ? layoutWidth : layoutHeight;
	const bottomAligned = profile.anchor === "bottom";
	const topAligned =
		(profile.anchor === "landscapeTop" && width > height) ||
		profile.anchor === "topLeft";
	const scale = bottomAligned
		? drawWidth / width
		: Math.min(drawWidth / width, drawHeight / height);
	const firstRow = bottomAligned
		? Math.max(0, Math.ceil(height - drawHeight / scale - 0.5))
		: 0;
	const ySign = profile.flipY ? -1 : 1;
	const turn = profile.counterClockwise ? -1 : 1;
	const columns = rotate ? textureHeight : textureWidth;
	const rows = rotate ? textureWidth : textureHeight;
	const aspect = width / height;
	const pose = profile.poses?.reduce((best, current) =>
		Math.abs(current[0] - aspect) < Math.abs(best[0] - aspect) ? current : best
	);
	const span = pose ? columns / (height * pose[1]) : 0;
	const ratio = zoom || 1;
	const horizontal = axis({
		size: width,
		origin: profile.anchor === "topLeft" ? 0 : 0.5,
		texels: columns,
		span: pose
			? span
			: ((profile.stretchTexture
					? columns / width
					: (scale * columns) / drawWidth) /
					ratio) *
				(rotate ? -turn * ySign : 1),
		stride: rotate ? textureWidth * 4 : 4,
	});
	const vertical = axis({
		size: height,
		offset: pose
			? pose[2] / 2
			: profile.landscape && width / height > (profile.landscape.aspect + 1) / 2
				? profile.landscape.offsetY
				: 0,
		origin: bottomAligned ? 1 : topAligned ? 0 : 0.5,
		texels: rows,
		span: pose
			? span
			: ((profile.stretchTexture
					? rows / height
					: (scale * rows) / drawHeight) /
					ratio) *
				(rotate ? turn : ySign),
		stride: rotate ? 4 : textureWidth * 4,
	});
	// Some atlases scale alpha before unpremultiplication, which clips saturated texels.
	const strength = Math.fround(secondaryValue);
	const mask = profile.alphaFirst ? strength : 1;
	// Scaling both unpremultiplied color and alpha squares the screen intensity.
	const opacity = profile.alphaFirst
		? 1
		: profile.opacitySquared
			? strength * strength
			: strength;
	const angle = hue * Math.PI * 2;
	const cosine = Math.cos(angle);
	const sine = Math.sin(angle) / Math.sqrt(3);
	const grayShare = (1 - cosine) / 3;
	const sample = new Float64Array(4);
	return ({ input, frame }: { input: Uint8Array; frame: Uint8Array }) => {
		if (
			input.length !== width * height * 4 ||
			frame.length !== textureWidth * textureHeight * 4
		)
			throw new RangeError("Unexpected sequence buffer size.");
		if (zoom < 0.0001) return input;
		const result = new Uint8ClampedArray(input);
		let pixel = firstRow * width * 4;
		for (let y = firstRow; y < height; y++) {
			const top = vertical.first[y];
			const bottom = vertical.last[y];
			const dy = vertical.weight[y];
			for (let x = 0; x < width; x++) {
				if (
					(zoom < 1 &&
						(Math.abs((x + 0.5) / width - 0.5) > zoom * 0.5 ||
							Math.abs((y + 0.5) / height - 0.5) > zoom * 0.5)) ||
					(pose &&
						outsideSprite({
							x,
							y,
							width,
							height,
							span,
							columns,
							rows,
							offset: pose[2],
						}))
				) {
					pixel += 4;
					continue;
				}
				const left = horizontal.first[x];
				const right = horizontal.last[x];
				const dx = horizontal.weight[x];
				// Atlas samples are premultiplied and texture filtering retains four fractional bits.
				for (let c = 0; c < 4; c++) {
					const u =
						frame[top + left + c] * (256 - dx) + frame[top + right + c] * dx;
					const v =
						frame[bottom + left + c] * (256 - dx) +
						frame[bottom + right + c] * dx;
					sample[c] = Math.round((u * (256 - dy) + v * dy) / 4096) / 16;
				}
				const coverage = sample[3] * mask;
				const alpha = coverage / 255;
				if (alpha > 0) {
					for (let c = 0; c < 3; c++) {
						const base = input[pixel + c];
						const color =
							hue === 1
								? Math.min(sample[c], coverage)
								: sample[c] * cosine +
									grayShare * (sample[0] + sample[1] + sample[2]) +
									sine * (sample[(c + 1) % 3] - sample[(c + 2) % 3]);
						let delta = color - base * alpha;
						if (blend === "overlay")
							delta = Math.min(base, 255 - base) * ((2 * color) / 255 - alpha);
						if (blend === "screen")
							delta = color * (1 - base / 255) * (profile.ripple ? alpha : 1);
						if (blend === "add") delta = Math.min((255 - base) * alpha, color);
						if (blend === "multiply") delta = base * (color / 255 - alpha);
						if (blend === "lighten") delta = Math.max(0, delta);
						result[pixel + c] = base + opacity * delta;
					}
				}
				pixel += 4;
			}
		}
		return new Uint8Array(result.buffer);
	};
}
