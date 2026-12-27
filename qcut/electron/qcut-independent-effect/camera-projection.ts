// The planes have no screen roll. Invert their homography without dividing
// by the determinant, which cancels at the homogeneous divide in the shader.
export function inverseCameraPlane({
	a,
	d,
	e,
	g,
	h,
	x,
	y,
	depth = 1,
}: {
	a: number;
	d: number;
	e: number;
	g: number;
	h: number;
	x: number;
	y: number;
	depth?: number;
}) {
	return [
		e * depth - y * h,
		x * h,
		-x * e,
		y * g - d * depth,
		a * depth - x * g,
		x * d - a * y,
		d * h - e * g,
		-a * h,
		a * e,
	];
}

export function cameraDistance({ width }: { width: number }) {
	return (width * 0.5) / Math.tan((19.8 * Math.PI) / 180);
}
