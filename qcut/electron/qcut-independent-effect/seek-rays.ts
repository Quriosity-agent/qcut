import type { LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
// Snapping noise to integer cells exposes even a one-ULP UV shift. Rasterize this
// pass with a top-left origin, then flip the layer back during source-over.
const noiseQuad = `#version 410 core
out vec2 vUv;
void main(){
 vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1);
 gl_Position = vec4(2. * corner - 1., 0., 1.);
 vUv = vec2(corner.x, 1. - corner.y);
}`;
const composite = `#version 410 core
uniform sampler2D sourceImage, noiseImage;
out vec4 pixel;
void main(){
 ivec2 p = ivec2(gl_FragCoord.xy);
 ivec2 q = ivec2(p.x, textureSize(noiseImage, 0).y - 1 - p.y);
 vec4 top = texelFetch(noiseImage, q, 0);
 pixel = top + texelFetch(sourceImage, p, 0) * (1. - top.a);
}`;

export function rayClock({
	seconds,
	values,
}: Pick<LayerSession, "values"> & { seconds: number }) {
	const [blur = 1, speed = 1 / 3] = values;
	const elapsed = Math.round(seconds * 1e6) / 1e6;
	const progress = Math.min(1, (elapsed * (0.7 + 0.9 * speed)) / 2);
	const remaining = 1 - progress;
	return [
		0.5 + 1.5 * progress,
		1 - 0.6 * remaining ** 4,
		10 * blur * remaining,
	];
}

export function rayStages({
	width,
	height,
	values,
	shaders,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	shaders: readonly Buffer[];
}) {
	if (shaders.length !== 6)
		throw new Error("Incomplete particle ray material.");
	const [extend, radial, crop, noise, extendVertex, cropVertex] = shaders;
	const [, , x = 0.5, y = 0.5] = values;
	const ratio = 1.2;
	const margin = (ratio - 1) / 2;
	const size = Math.min(width, height);
	const scale = 720 / size;
	const expanded = {
		width: Math.floor(width * ratio),
		height: Math.floor(height * ratio),
	};
	const uniforms = {
		u_core: 180,
		u_center: [(x + margin) * width * scale, (y + margin) * height * scale],
		u_screen_size: [width * scale * ratio, height * scale * ratio],
	};
	const passes: Stage[] = [
		{
			...pairedShaders({
				fragment: extend,
				vertex: extendVertex,
				replace: { u_scale: "qClock.y" },
			}),
			uniforms: { u_ratio: ratio },
			inputs: { u_tex: 0 },
			...expanded,
		},
	];
	// The intermediate targets alternate resolutions even after the blur radius reaches zero.
	for (const divisor of [1, 2, 4, 8]) {
		const full = passes.length % 2 === 1;
		passes.push({
			source: fragment({
				bytes: radial,
				replace: { u_radius: "qClock.z/" + divisor + ".0" },
			}),
			inputs: { u_tex: passes.length },
			uniforms,
			...(full ? { width, height } : expanded),
		});
	}
	const cropped = passes.push({
		...pairedShaders({ fragment: crop, vertex: cropVertex }),
		inputs: { u_tex: passes.length },
		uniforms: { u_ratio: ratio, u_opacity: 1 },
	});
	const layer = passes.push({
		vertex: noiseQuad,
		source: fragment({ bytes: noise, replace: { timer: "qClock.x" } }),
		inputs: { inputImageTexture: cropped },
		uniforms: {
			screenSize: [width, height],
			m_resolution_scale: size / 360,
			center: [x, y],
		},
	});
	passes.push({
		source: composite,
		inputs: { sourceImage: 0, noiseImage: layer },
		uniforms: {},
	});
	return passes;
}

export function openRays({ ...session }: LayerSession) {
	return openGraphSession({
		...session,
		passes: rayStages({ ...session, shaders: materialStages(session) }),
		clock: ({ seconds }) => rayClock({ seconds, values: session.values }),
	});
}
