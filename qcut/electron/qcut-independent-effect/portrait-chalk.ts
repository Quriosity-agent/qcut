import { layerGraph } from "./layer-composition.js";
import { fragment, materialGlsl } from "./seek-graph.js";
import {
	portraitStampScale,
	spriteStream,
	type StrokeOptions,
} from "./contour-sprites.js";
import { createChalkReader, chalkPositions } from "./chalk-outline.js";

export function chalkGraph({
	width,
	height,
	maskWidth,
	maskHeight,
	values,
	shaders,
}: StrokeOptions) {
	const graph = layerGraph({ width, height });
	const reader = createChalkReader({ maskWidth, maskHeight });
	const [hue = 0, thickness = 0.5] = values;
	const ratio = width / height;
	const size =
		portraitStampScale({ size: 0.038 + 0.08 * thickness, ratio }) *
		0.35 *
		ratio;
	// Bind the verified brush vertex material to instanced, pre-rounded corners.
	const varyings = materialGlsl({
		bytes: shaders[4],
		replace: { entityNum: "qClock.y" },
	})
		.replace(/(id1|p1)\+=dot\(\1,\1\+(2\.\d+)\);/g, "$1=fma($1,$1+$2,$1);")
		.replace(/attribute\s+vec\d\s+\w+;/g, "")
		.replace(/\bvarying\b/g, "out")
		.replace(
			/void main\s*\(\)/,
			"void stamp(vec3 position,vec2 texcoord0,vec2 texcoord1)"
		);
	const data = spriteStream({
		capacity: 16384,
		stride: 5,
		varyings,
		vertexBody: `
 stamp(vec3(mix(data.xy,vec2(data.w,readValue(sprite*5+4)),coord),float(sprite)),coord,vec2(data.z));`,
	});
	const target = {
		width: Math.floor((432 * width) / Math.min(width, height)),
		height: Math.floor((432 * height) / Math.min(width, height)),
	};
	let state = { length: 0, count: 0 };
	// The particle blend multiplies RGB by alpha. Keep the brush red channel straight.
	const paint = graph.stage({
		geometry: {
			...data.geometry,
			indices: Buffer.from(new Uint16Array([2, 3, 0, 3, 1, 0]).buffer),
		},
		depthClear: "particles",
		vertex: data.vertex,
		source: `#version 410 core
 out vec4 pixel;
 #define gl_FragColor pixel
 #define texture2D texture
 ${materialGlsl({ bytes: shaders[3] })
		.replace("result*vec3", "vec3")
		.replace(/\bvarying\b/g, "in")}`,
		inputs: { positions: -2, noiseTex: -3, grainTex: -4 },
		uniforms: {},
		...target,
		clock: () => [state.count, state.length],
	});
	let src = paint;
	for (const index of [1, 2]) {
		src = graph.stage({
			source: fragment({ bytes: shaders[index], replace: { blurSize: "0." } }),
			inputs: { inputImageTexture: src },
			uniforms: {
				u_ScreenParams: [
					target.width,
					target.height,
					1 + 1 / target.width,
					1 + 1 / target.height,
				],
			},
			...target,
		});
	}
	graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: { u_base: 0, u_src1: src, u_pattern: -5 },
		uniforms: { u_color: hue },
	});
	return {
		...graph,
		data,
		update({ bytes }: { bytes: Uint8Array }) {
			state = chalkPositions({
				contours: reader.read({ mask: bytes }),
				width: reader.width,
				height: reader.height,
				slots: data.slots,
				size,
			});
		},
	};
}
