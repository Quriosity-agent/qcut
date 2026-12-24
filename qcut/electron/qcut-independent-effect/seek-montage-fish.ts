import { fragment, type Stage } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import type { MontageMaterial as Material } from "./seek-montage.js";
import { pairedShaders } from "./layer-vertex.js";
export function fish({ values, width, height, shaders }: Material) {
	const [intensity, filter = 1, size, texture] = values;
	const [
		edge,
		blur,
		merge,
		orton,
		softX,
		softY,
		sharpX,
		sharpY,
		refract,
		lens,
		light,
		focus,
		spread,
		frame,
		lut,
		edgeV,
		blurV,
		frameV,
	] = shaders;
	const dx = 0.00277778,
		dy = 0.00138889;
	const passes: Stage[] = [];
	function add({
		bytes,
		vertex,
		source,
		uniforms,
		inputs = {},
	}: {
		bytes: Buffer;
		vertex?: Buffer;
		source?: number;
		uniforms: Stage["uniforms"];
		inputs?: Stage["inputs"];
	}) {
		const shader = vertex
			? pairedShaders({ fragment: bytes, vertex })
			: { source: fragment({ bytes }) };
		return passes.push({
			...shader,
			inputs:
				source !== undefined
					? { ...inputs, inputImageTexture: source }
					: inputs,
			uniforms,
		});
	}
	const blurPass = ({ source, range }: { source: number; range: number }) => {
		for (const r of [range, range / 2])
			for (const y of [false, true]) {
				source = add({
					bytes: blur,
					vertex: blurV,
					source,
					uniforms: {
						recScreenWidth: y ? 0 : dx,
						recScreenHight: y ? dy : 0,
						blurRange: r,
					},
				});
			}
		return source;
	};
	const edgeIn = add({
		bytes: edge,
		vertex: edgeV,
		source: 0,
		uniforms: { recScreenWidth: dx, recScreenHight: dy, edgeRange: 1.8 },
	});
	const edgeTex = blurPass({ source: edgeIn, range: 2 });
	const edgedTex = add({
		bytes: merge,
		inputs: { baseTex: 0, edgeTex },
		uniforms: { edgeInt: 1.5, cutoff: 0.8, bloomInt: 4 },
	});
	const bluredTex = blurPass({ source: edgedTex, range: 3 });
	let input = add({
		bytes: orton,
		inputs: { baseTex: 0, edgedTex, bluredTex },
		uniforms: {
			softenInt: 0.6,
			sharpenInt: 1,
			geInt: 1,
			u_alpha: texture === undefined ? 0.8 : texture * 0.45,
		},
	});
	const soft = {
		inputWidth: width,
		inputHeight: height,
		blurSize: (texture ?? 0.5) * 0.6,
	};
	input = add({ bytes: softX, source: input, uniforms: soft });
	const softBase = add({ bytes: softY, source: input, uniforms: soft });
	const sharp = {
		imageWidth: width,
		imageHeight: height,
		blurRadius: 2,
		blurStep1: 0.261,
	};
	input = add({ bytes: sharpX, source: softBase, uniforms: sharp });
	input = add({
		bytes: sharpY,
		source: input,
		uniforms: { ...sharp, sharpness: (texture ?? 0.5) * 5 },
		inputs: { firstBlurTexture: softBase },
	});
	input = add({
		bytes: lut,
		source: input,
		inputs: { inputImageTexture2: -1 },
		uniforms: { uniAlpha: filter },
	});
	const circle = {
		texW: width,
		texH: height,
		circleSize: size === undefined ? 0.7 : 0.6 + 0.5 * size,
	};
	input = add({
		bytes: refract,
		source: input,
		uniforms: {
			...circle,
			R: 1,
			value: 15,
			p: 1,
			distortion: 300 - 290 * Math.sqrt(0.135),
		},
	});
	input = add({
		bytes: lens,
		source: input,
		uniforms: {
			...circle,
			R: 0.4875,
			value: intensity === undefined ? 3 : intensity * 4.1184,
			size: 2.5,
		},
	});
	input = add({
		bytes: light,
		source: input,
		uniforms: { ...circle, blurSize: -4, size: 1, lightSize: 0.8 },
	});
	input = add({
		bytes: focus,
		source: input,
		uniforms: { ...circle, blurSize: -4, size: 1, lightSize: 0.9 },
	});
	input = add({
		bytes: spread,
		source: input,
		uniforms: { ...circle, blurSize: 0.1, size: 1, lightSize: 0.9 },
	});
	input = add({
		bytes: frame,
		vertex: frameV,
		source: input,
		inputs: { sucaiTexture: -2, maskTexture: -3 },
		uniforms: {
			...circle,
			changSize: 0.62,
			size: 1,
			colSize: (texture ?? 0.55) * 10,
		},
	});
	const layer = input;
	passes.push(sourceOverStage({ layer }));
	return { passes, premultiply: "sucaiAll.png", clock: () => [0, 0, 0, 0] };
}
