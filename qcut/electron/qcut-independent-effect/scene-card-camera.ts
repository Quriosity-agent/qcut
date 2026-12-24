import { sceneFocalLength } from "./scene-surface.js";

export interface CardPose {
	x?: number;
	y?: number;
	z?: number;
	pitch?: number;
	yaw?: number;
	roll?: number;
	size?: number;
	aspect?: number;
	twist?: number;
	alpha?: number;
	light?: number;
}

export function cardCamera({
	x = 0,
	y = 0,
	z = 10,
	targetZ = 0,
	focal = sceneFocalLength,
}: {
	x?: number;
	y?: number;
	z?: number;
	targetZ?: number;
	focal?: number;
} = {}) {
	const dz = z - targetZ;
	const distance = Math.hypot(x, y, dz);
	const planar = Math.hypot(x, dz);
	if (
		!Number.isFinite(distance) ||
		planar === 0 ||
		!Number.isFinite(focal) ||
		focal <= 0
	)
		throw new Error("Invalid scene camera.");
	const f = focal;
	const right = [(f * dz) / planar, 0, (-f * x) / planar];
	const up = [
		(-f * x * y) / (distance * planar),
		(f * planar) / distance,
		(-f * dz * y) / (distance * planar),
	];
	const ahead = [-x / distance, -y / distance, -dz / distance];
	const axes = [right, up, ahead];

	return ({
		x: cx = 0,
		y: cy = 0,
		z: cz = 0,
		pitch = 0,
		yaw = 0,
		roll = 0,
		size = 10,
		aspect = 1,
		twist = 0,
		alpha = 1,
		light = 1,
	}: CardPose) => {
		const sx = Math.sin(pitch),
			sy = Math.sin(yaw),
			sz = Math.sin(roll);
		const ax = Math.cos(pitch),
			ay = Math.cos(yaw),
			az = Math.cos(roll);
		const style = [light, alpha, size];
		// Apply the inverse of the parent's diagonal-axis rotation to the camera basis.
		const a = Math.cos(twist),
			b = Math.sin(twist) * Math.SQRT1_2,
			c = (1 - a) * 0.5;
		return axes.flatMap(([r, t, h], i) => {
			const u = r * a + b * (t - h),
				v = t + (h - t) * c - b * r,
				w = h + (t - h) * c + b * r;
			return [
				u * ay * az +
					v * (ax * sz + sx * sy * az) +
					w * (sx * sz - ax * sy * az),
				(-u * ay * sz +
					v * (ax * az - sx * sy * sz) +
					w * (sx * az + ax * sy * sz)) *
					aspect,
				u * cx + v * cy + w * cz - (r * x + t * y + h * z),
				style[i],
			];
		});
	};
}
export function cardFrame({
	camera,
	cards,
}: {
	camera: ReturnType<typeof cardCamera>;
	cards: CardPose[];
}) {
	return cards
		.map(camera)
		.sort((a, b) => b[10] - a[10])
		.flat();
}

export function cardVertex({ count }: { count: number }) {
	return `#version 410 core
layout(location=0) in vec2 uv;
layout(location=1) in vec2 face;
uniform vec4 qCards[${3 * count}];
out vec2 vUv;
flat out vec2 style;
void main(){
 int base=int(face.x)*3;
 vec4 x=qCards[base], y=qCards[base+1], z=qCards[base+2];
 vec2 extent=(uv-.5)*z.w;
 float w=dot(vec3(extent,1.),z.xyz);
 gl_Position=vec4(dot(vec3(extent,1.),x.xyz),dot(vec3(extent,1.),y.xyz),1.00001991*w-.20000199,w);
 style=vec2(x.w,y.w);
 vUv=uv;
}`;
}
