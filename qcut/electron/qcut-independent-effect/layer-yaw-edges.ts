// The native hit test rounds the two origins separately. Along a shared
// edge, subtracting already-rounded corners can reject both triangles.
export function yawTriangles({ pose }: { pose: readonly number[] }) {
	const f = Math.fround;
	const [tx, ty, tz, y, x, z] = pose.map(Math.fround);
	const bump = f(1e-5);
	const aX = x * 10,
		aY = y * 10,
		aZ = z * 10;
	const nearX = f(-aX + tx),
		nearY = f(-aY + ty),
		nearZ = f(-aZ + tz);
	const farX = f(-aX + f(tx - bump)),
		farY = f(aY + ty);
	const acrossZ = f(aZ + f(aZ));
	const alongY = f(f(aY) - aY);
	return [
		nearX,
		nearY,
		nearZ,
		f(f(aX + tx) + f(aX - tx + bump)),
		alongY,
		acrossZ,
		f(f(aX) - aX),
		f(f(aY + f(ty + bump)) - nearY),
		f(f(aZ) - aZ),
		farX,
		farY,
		nearZ,
		f(f(aX + tx) - farX),
		f(f(-aY + f(ty - bump)) - farY),
		acrossZ,
		f(f(f(aX) + tx) - farX),
		alongY,
		acrossZ,
	];
}
