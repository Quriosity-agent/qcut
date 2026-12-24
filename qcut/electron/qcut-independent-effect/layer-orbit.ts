import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

// Round at each native vector, quaternion and transform boundary. A single
// ULP can change which triangle accepts a ray on the mirrored diagonal.
export function orbitTransform({
	scale,
	angle,
}: {
	scale: number;
	angle: number;
}) {
	const round = Math.fround;
	const size = round(round(scale) / 100);
	const radians = round((round(angle) * Math.PI) / 180);
	const z = round(Math.sin(-radians / 2));
	const w = round(Math.cos(-radians / 2));
	const cosine = round(1 - round(2 * z * z));
	const sine = round(2 * z * w);
	return [size, radians, round(cosine * size), round(sine * size)];
}

export function orbitLens({
	width,
	height,
	fovX = 39.6,
}: {
	width: number;
	height: number;
	fovX?: number;
}) {
	const aspect = width / height;
	const depth = aspect / Math.tan((fovX * Math.PI) / 360);
	const fov = Math.fround((360 * Math.atan(1 / depth)) / Math.PI);
	const halfAngle = Math.fround(Math.fround(fov / 360) * Math.fround(Math.PI));
	const focalY = Math.fround(
		Math.fround(Math.cos(halfAngle)) / Math.fround(Math.sin(halfAngle))
	);
	const focalX = Math.fround(focalY / Math.fround(aspect));
	const near = 0.1;
	const far = 1000;
	return {
		aspect,
		depth,
		rayScale: [
			1 / focalX,
			1 / focalY,
			Math.fround(near + far) / (2 * near * far),
		],
	};
}

// Preserve the material’s triangle intersections and mirrored fallback along the shared diagonal.
export function orbitSource({
	bytes,
	translated = false,
	animateOpacity = false,
	yaw = false,
}: {
	bytes: Buffer;
	translated?: boolean;
	animateOpacity?: boolean;
	yaw?: boolean;
}) {
	const translation = translated ? "qClock.xy" : "0.,0.";
	const columns = yaw
		? `
 return mat4(vec4(qExtra.x,0.,qExtra.y,0.),vec4(0.,qClock.w,0.,0.),
             vec4(qExtra.z,0.,qExtra.w,0.),vec4(qClock.xyz,1.));`
		: `
 vec2 column=qClock.zw;
 return mat4(vec4(qExtra.xy,0.,0.),vec4(-column.y,column.x,0.,0.),
             vec4(0.,0.,1.,0.),vec4(${translation},-depth,1.));`;
	const view = `
 uniform float depth;
 uniform vec3 rayScale;
 mat4 orbitView(){
  ${columns}
 }
 vec3 orbitDirection(vec3 v){
  return v*inversesqrt(fma(v.z,v.z,fma(v.y,v.y,v.x*v.x)));
 }
 #define u_mvMat orbitView()
 #define u_pMat mat4(rayScale.x,0.,0.,0.,0.,rayScale.y,0.,0.,0.,0.,0.,0.,0.,0.,-1.,rayScale.z)
`;
	const shader = fragment({ bytes });
	if (
		!shader.includes("uniform mat4 u_mvMat;") ||
		!shader.includes("uniform mat4 u_pMat;")
	)
		throw new Error("Invalid orbit projection.");
	return (
		(
			animateOpacity
				? shader
						.replace(/uniform\s+float\s+u_alpha\s*;/, "")
						.replaceAll(/\bu_alpha\b/g, "qExtra.z")
				: shader
		)
			.replace("uniform mat4 u_mvMat;", view)
			.replace("uniform mat4 u_pMat;", "")
			.replace(
				"normalize((_505.xyz / vec3(_t16.w)) - vec3(0.0))",
				"orbitDirection(_505.xyz/_t16.w)"
			)
			// Metal combines the signed columns before scaling the ray plane by ten.
			.replaceAll(
				/\(_p0 \* vec4\((-?10\.0), (-?10\.0), 0\.0, 1\.0\)\)\.xyz/g,
				"((_p0[0]*sign($1)+_p0[1]*sign($2))*10.+_p0[3]).xyz"
			)
			.replaceAll(
				/(_524|_529) ([+-]) (vec3\([^;]+\))/g,
				(match, corner: string, op: string, delta: string) => {
					// A translated plane rounds the world position before the seam offset.
					if (translated) return match;
					const ray =
						corner === "_524"
							? "_p0[0].xyz-_p0[1].xyz"
							: "_p0[1].xyz-_p0[0].xyz";
					return `fma(${ray},vec3(10.),_p0[3].xyz${op}${delta})`;
				}
			)
			.replace(/^[ \t]+/gm, "")
			.replace(/ *([,;{}=()]) */g, "$1")
	);
}

// Metal rounds the two nudged coordinates before subtracting the origin.
// Keeping the other two multiply-adds fused preserves the shared diagonal.
export function orbitEdgeClock({
	transform: [, , c, s],
	aspect,
}: {
	transform: ReturnType<typeof orbitTransform>;
	aspect: number;
}) {
	const f = Math.fround;
	const x = f(c * f(aspect));
	const y = f(s * f(aspect));
	const originX = f(-10 * f(x - s));
	const originY = f(-10 * f(y + c));
	const dx = f(x + s);
	const dy = f(y - c);
	const nudge = f(1e-5);
	return [
		f(f(f(dx * 10) + nudge) - originX),
		f(dy * 10 - originY),
		c,
		s,
		x,
		y,
		f(-dx * 10 - originX),
		f(f(f(-dy * 10) + nudge) - originY),
	];
}

export function roundedEdges({
	source,
	spatial = false,
}: {
	source: string;
	spatial?: boolean;
}) {
	const first = "vec3 _404=_p3 - _p2;";
	const second = "vec3 _408=_p4 - _p2;";
	if (!source.includes(first) || !source.includes(second))
		throw new Error("Missing orbit triangle edges.");
	const forward = "vec3(qClock.xy,0.)";
	const reverse = "vec3(qExtra.zw,0.)";
	const triangles = new Set<string>();
	const result = source
		.replace(first, "vec3 _404=_p3;")
		.replace(second, "vec3 _408=_p4;")
		.replaceAll(
			/(_t2([0-3])=_f7\(\w+,\w+,)(\w+),(\w+),(\w+)\);/g,
			(
				_match,
				start: string,
				index: string,
				origin: string,
				a: string,
				b: string
			) => {
				triangles.add(index);
				if (spatial) {
					const offset = (Number(index) % 2) * 3;
					const edge = Number(index) < 2 ? 1 : 2;
					return `${start}qCorners[${offset}],qCorners[${offset + edge}],qCorners[${offset + 3 - edge}]);`;
				}
				const head = start + origin + ",";
				if (index === "0") return `${head}${forward},${reverse});`;
				if (index === "2") return `${head}${reverse},${forward});`;
				return `${head}${a}-${origin},${b}-${origin});`;
			}
		);
	if (triangles.size !== 4) throw new Error("Missing orbit triangle calls.");
	if (!spatial) return result;
	const declaration = "vec4 _f7(";
	if (!result.includes(declaration))
		throw new Error("Missing orbit intersection.");
	return result.replace(
		declaration,
		"uniform vec3 qCorners[6];\n" + declaration
	);
}

export function orbitBindings({
	lens,
	layer,
	base,
	mask,
	blendMode = 0,
	matteMode = 0,
	mirror = false,
	alpha,
	opacity = Number(base !== undefined),
}: {
	lens: ReturnType<typeof orbitLens>;
	layer: number;
	base?: number;
	mask?: number;
	blendMode?: number;
	matteMode?: number;
	mirror?: boolean;
	alpha?: number;
	opacity?: number;
}) {
	const blend = Number(base !== undefined);
	const matte = Number(mask !== undefined);
	return {
		inputs: {
			u_sourceTexture: layer,
			u_baseTexure: base ?? 0,
			u_maskTexture: mask ?? 0,
		},
		uniforms: {
			...lens,
			u_mirrorEdge: Number(mirror),
			...(alpha === undefined ? {} : { u_alpha: alpha }),
			u_hasTrs: 1,
			u_hasBlend: blend,
			u_hasMatte: matte,
			u_layerType: 0,
			u_hasSourceTexture: 1,
			u_hasBaseTexture: blend,
			u_layerOpacity: opacity,
			u_matteMode: matteMode,
			u_enableMatte: matte,
			u_blendMode: blendMode,
		},
	};
}
export function orbitLayer({
	graph,
	width,
	height,
	bytes,
	layer,
	clock,
	mirror = false,
	preserveEdges = false,
	translated = false,
	alpha = 1,
	base,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	layer: number;
	clock: (frame: FrameTime) => ReturnType<typeof orbitTransform>;
	mirror?: boolean;
	preserveEdges?: boolean;
	translated?: boolean;
	alpha?: number;
	base?: number;
}) {
	const lens = orbitLens({ width, height });

	const aspect = Math.fround(lens.aspect);
	// The projected edges occupy the same clock slots as translation.
	const edges = mirror || preserveEdges;
	if (edges && translated)
		throw new Error("Mirrored orbit translation is unsupported.");
	const source = orbitSource({ bytes, translated });
	return graph.stage({
		source: edges ? roundedEdges({ source }) : source,
		...orbitBindings({ lens, layer, base, mirror, alpha, opacity: 1 }),
		clock: (frame) => {
			const transform = clock(frame);
			if (edges) return orbitEdgeClock({ transform, aspect });
			return [...transform, transform[2] * aspect, transform[3] * aspect];
		},
	});
}
