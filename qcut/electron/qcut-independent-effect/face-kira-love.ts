import {
	kiraSharpness,
	kiraParticles,
	type KiraMaterial,
} from "./face-kira.js";
import { faceCoverage } from "./face-mask.js";
import { fragment } from "./seek-graph.js";

export function loveGlitter(surface: KiraMaterial) {
	const { graph, width, height, controls, shaders } = surface;
	if (shaders.length !== 18 || controls.length !== 7)
		throw new Error("Incomplete love sparkle material.");
	const [
		mix,
		blurX,
		blurY,
		enhance,
		edge,
		grade,
		edgeY,
		shift,
		faceMask,
		edgeX,
		shader,
		dots,
		light,
		x,
		h,
		y,
		v,
		vertex,
	] = shaders;
	const [size, number, rotation, blur, range, sharpness, filter] = controls;
	const coverage = faceCoverage({ ...surface, mask: faceMask });
	const face = graph.stage({
		source: `#version 410 core
in vec2 vUv; out vec4 pixel; uniform sampler2D mask;
void main(){ vec4 c=texture(mask,vUv);pixel=vec4(c.rgb+1.-c.a,1.); }`,
		inputs: { mask: coverage },
		uniforms: {},
	});
	const shield = faceCoverage({
		...surface,
		mask: dots,
		image: -5,
		intensity: 2,
	});
	const scale = Math.min(width, height) / 720;
	const grid = {
		width: Math.floor(width / scale),
		height: Math.floor(height / scale),
	};
	const dims = { imageWidth: grid.width, imageHeight: grid.height };
	const enhanced = graph.stage({
		source: fragment({ bytes: edge }),
		inputs: { inputImageTexture: 0, faceMaskTex: face },
		uniforms: { amount: 0.005 },
	});
	const shifted = graph.stage({
		source: fragment({ bytes: shift }).replace(
			"#define textureCoordinate vUv",
			"#define textureCoordinate vec2(vUv.x,1.-vUv.y)"
		),
		inputs: { inputImageTexture: enhanced, faceMaskTex: face },
		uniforms: {
			imageWidth: 1080,
			imageHeight: 1920,
			rx: 0,
			ry: -3,
			gx: -3,
			gy: 3,
			bx: 3,
			by: 3,
		},
	});
	const outer = graph.stage({
		source: fragment({ bytes: edgeX }),
		inputs: { inputImageTexture: shifted },
		uniforms: { ...dims, blurStep: [2, 0] },
	});
	const softened = graph.stage({
		source: fragment({ bytes: edgeY }),
		inputs: { inputImageTexture: outer },
		uniforms: {
			...dims,
			blurStep: [0, 2],
			strength: 2 * range,
			addstrength: 0.6,
		},
	});
	const detail = graph.stage({
		source: fragment({ bytes: enhance }),
		inputs: { inputImageTexture: enhanced, inputImageTexture1: softened },
		uniforms: { imageWidth: grid.width },
	});
	const pass = graph.stage({
		source: fragment({ bytes: blurX }),
		inputs: { inputImageTexture: detail },
		uniforms: { ...dims, blurRadius: 16, blurStep: [0.1, 0] },
	});
	const halo = graph.stage({
		source: fragment({ bytes: blurY }),
		inputs: { inputImageTexture: pass },
		uniforms: { ...dims, blurRadius: 16, blurStep: [0, 0.1] },
	});
	const glow = graph.stage({
		source: fragment({ bytes: mix }),
		inputs: { inputImageTexture: detail, blurImageTexture: halo },
		uniforms: {},
	});
	const graded = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { inputImageTexture: glow, inputImageTexture2: -4 },
		uniforms: { uniAlpha: filter },
	});
	const plate = kiraSharpness({
		graph,
		...grid,
		input: graded,
		shaders: [h, v, x, y],
		blur: blur * 0.6,
		step: sharpness * 3,
		sharpness: blur * 4.5,
	});
	const stars = kiraParticles({
		...surface,
		plate,
		vertex,
		shader,
		diameter: 200,
		inputs: {
			u_Input: -6,
			u_Input2: -7,
			u_Input3: -8,
			u_KiraTexture: -11,
			u_NoiseTexture: -9,
			u_mask: shield,
		},
		uniforms: {
			u_KiraSizeRandomMin: 0.1,
			u_KiraSizeRandomMax: 0.9,
			u_KiraSizeEnableRandom: 1,
			imageWidth: 720,
			original_size: 720,
			screenSize: [width / height, 1],
			speed: [1, 1, 1, 1],
			kira1_scale: size * 2,
			scaleSize: 1.325,
			numberIntensity: 1 - 0.8 * number,
			Rotation: 360 * rotation,
			kira1_bright: 0.5,
			kira2_bright: 1,
			kira3_bright: 1,
			kira1_alpha: 0.7,
		},
	});
	graph.stage({
		source: fragment({ bytes: light }),
		inputs: { u_base: stars, u_src1: -10 },
		uniforms: { u_opacity1: filter },
	});
}
