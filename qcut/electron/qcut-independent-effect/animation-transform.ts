interface View {
	width: number;
	height: number;
}
export interface AnimatedPlane extends View {
	x: number;
	y: number;
	anchorX?: number;
	anchorY?: number;
	scale?: number;
	scaleY?: number;
	rotation?: number;
}

// Transform a screen sample through the parents into the innermost layer.
// The material consumes column vectors. Only normalized passes use a viewport.
export function writeLayerTransform({
	output,
	planes,
	viewport,
	offset = 0,
}: {
	output: Float32Array;
	planes: readonly AnimatedPlane[];
	viewport?: View;
	offset?: number;
}) {
	const leaf = planes.at(-1);
	if (
		!leaf ||
		!Number.isSafeInteger(offset) ||
		offset < 0 ||
		offset + 9 > output.length
	)
		throw new RangeError("Invalid animation transform target.");
	let a = viewport?.width ?? 1;
	let b = 0;
	let c = 0;
	let d = viewport?.height ?? 1;
	let tx = 0;
	let ty = 0;
	if (!(a > 0 && d > 0)) throw new RangeError("Invalid animation viewport.");
	for (const {
		width,
		height,
		x,
		y,
		anchorX = 0.5,
		anchorY = 0.5,
		scale = 1,
		scaleY = scale,
		rotation = 0,
	} of planes) {
		if (
			!(width > 0 && height > 0) ||
			!Number.isFinite(scale) ||
			!Number.isFinite(scaleY) ||
			scale === 0 ||
			scaleY === 0
		)
			throw new RangeError("Invalid animation plane.");
		const angle = (-rotation * Math.PI) / 180;
		const cos = Math.cos(angle);
		const sin = Math.sin(angle);
		const xx = cos / scale;
		const xy = -sin / scaleY;
		const yx = sin / scale;
		const yy = cos / scaleY;
		const dx = tx - x;
		const dy = ty - y;
		tx = xx * dx + xy * dy + anchorX * width;
		ty = yx * dx + yy * dy + anchorY * height;
		const left = xx * a + xy * b;
		const right = xx * c + xy * d;
		b = yx * a + yy * b;
		d = yx * c + yy * d;
		a = left;
		c = right;
	}
	const sx = viewport ? leaf.width : 1;
	const sy = viewport ? leaf.height : 1;
	output.set(
		[a / sx, b / sy, 0, c / sx, d / sy, 0, tx / sx, ty / sy, 1],
		offset
	);
	for (let i = offset; i < offset + 9; i++) {
		if (!Number.isFinite(output[i]))
			throw new RangeError("Invalid animation transform.");
	}
}
