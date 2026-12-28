import {
	kiraSharpness,
	kiraBloom,
	kiraParticles,
	type KiraMaterial,
} from "./face-kira.js";
import { faceCoverage } from "./face-mask.js";
import { fragment } from "./seek-graph.js";
import { pairedShaders } from "./layer-vertex.js";

import { landmarkRectangle } from "./face-rectangle.js";
import type { FacePropSample } from "./face-prop-transform.js";

export function fishLensClock({ circleSize }: { circleSize: number }) {
	const triggers: number[] = [];
	return ({ seconds, area }: { seconds: number; area: number }) => {
		if (
			area > 0.07 &&
			triggers.every((start) => Math.abs(seconds - start) > 3)
		) {
			triggers.push(seconds);
		}
		let start = -Infinity;
		for (const stamp of triggers) {
			if (stamp < seconds + 0.01 && stamp > start) start = stamp;
		}
		const elapsed = Math.max(0, Math.min(1, seconds - start));
		return (-3 * Math.min(elapsed, 1 - elapsed)) / circleSize;
	};
}

export function fishGlitter(
	surface: KiraMaterial & { current: () => FacePropSample | null }
) {
	const { graph, width, height, controls, shaders } = surface;
	if (shaders.length !== 23 || controls.length !== 6)
		throw new Error("Incomplete fisheye sparkle material.");
	const [
		shift,
		tint,
		shader,
		edge,
		blur,
		merge,
		mix,
		grade,
		h,
		v,
		x,
		y,
		fish,
		warp,
		radial,
		light,
		spin,
		overlay,
		mask,
		vertex,
		edgeVertex,
		blurVertex,
		placement,
	] = shaders;
	const [size, center, number, intensity, filter, texture] = controls;
	const shield = faceCoverage({
		...surface,
		mask,
		scale: 180 / Math.min(width, height),
	});
	const plate = graph.stage({
		source: fragment({ bytes: tint }),
		inputs: { inputImageTexture: 0, inputImageTexture2: -4 },
		uniforms: { uniAlpha: filter },
	});
	const stars = kiraParticles({
		...surface,
		plate,
		vertex,
		shader,
		diameter: 200,
		inputs: {
			u_Input2: -5,
			u_NoiseTexture: -6,
			u_KiraTexture: -14,
			u_mask: shield,
		},
		uniforms: {
			u_KiraSizeRandomMin: 0.1,
			u_KiraSizeRandomMax: 0.9,
			u_KiraSizeEnableRandom: 1,
			screenSize: [width, height],
			scaleSize: 0.759,
			numberIntensity: 1 - number,
			kira2_scale: 0.3,
			Rotation: 0,
			kira2_bright: 1,
			kira2_alpha: 1,
			strength: 1,
		},
	});
	const textured = graph.stage({
		source: fragment({ bytes: shift }),
		inputs: { inputImageTexture: stars, alphaTexture: 0, sucaiTexture: -7 },
		uniforms: {
			imageWidth: 1080,
			imageHeight: 1920,
			flagFloat: 1,
			sucaiAlpha: filter,
		},
	});
	const outline = kiraBloom({
		graph,
		plate: textured,
		edge,
		edgeVertex,
		blur,
		blurVertex,
		range: 1,
	});
	const edged = graph.stage({
		source: fragment({ bytes: merge }),
		inputs: { baseTex: textured, edgeTex: outline },
		uniforms: { edgeInt: 1.5, cutoff: 0.8, bloomInt: 4 },
	});
	const bloom = kiraBloom({
		graph,
		plate: edged,
		blur,
		blurVertex,
		range: 1.5,
	});
	const glow = graph.stage({
		source: fragment({ bytes: mix }),
		inputs: { baseTex: textured, edgedTex: edged, bluredTex: bloom },
		uniforms: {
			softenInt: 0.6,
			sharpenInt: 1,
			geInt: 1,
			u_alpha: texture * 0.45,
		},
	});
	const sharp = kiraSharpness({
		graph,
		width,
		height,
		input: glow,
		shaders: [h, v, x, y],
		blur: 0.12,
		step: 0.261,
		sharpness: 1,
	});
	const circleSize = size * 0.45 + 0.65;
	const dimensions = {
		texW: width,
		texH: height,
		circleSize,
		centerX: (center - 0.5) * 0.2 + 0.5,
	};
	const u_ScreenParams = [width, height, 1 + 1 / width, 1 + 1 / height];
	const lens = fishLensClock({ circleSize });
	let input = graph.stage({
		source: fragment({ bytes: grade, replace: { blurSize: "qClock.x" } }),
		inputs: { inputImageTexture: sharp, inputImageTexture2: -8 },
		uniforms: { ...dimensions, u_ScreenParams, rotAngle: 0, uniAlpha: filter },
		clock: ({ seconds }) => {
			const face = surface.current();
			if (!face?.points.length) return [lens({ seconds, area: 0 })];
			// Working meshes start with the primary 106 landmarks. Radial support vertices extend outside the face.
			const sample = { points: face.points.slice(0, 106) };
			const rect = landmarkRectangle({ sample, width, height, compact: false });
			return [lens({ seconds, area: rect.width * rect.height })];
		},
	});
	input = graph.stage({
		source: fragment({ bytes: fish }),
		inputs: { inputImageTexture: input },
		uniforms: {
			...dimensions,
			R: 1,
			p: 1,
			value: 15,
			distortion: 300 - 290 * Math.sqrt(0.15 * 0.9),
		},
	});
	input = graph.stage({
		source: fragment({ bytes: warp }),
		inputs: { inputImageTexture: input },
		uniforms: { ...dimensions, R: 0.4875, value: 1.144 * 3.6 * intensity },
	});
	for (const bytes of [radial, light, spin]) {
		input = graph.stage({
			source: fragment({ bytes }),
			inputs: { inputImageTexture: input },
			uniforms: { ...dimensions, blurSize: bytes === spin ? 0.1 : -4 },
		});
	}
	graph.stage({
		...pairedShaders({ vertex: placement, fragment: overlay }),
		inputs: {
			inputImageTexture: input,
			addMaskTex: -9,
			normalTex: -10,
			screenTex: -11,
			noiseTex: -12,
			maskTexture: -13,
		},
		uniforms: {
			...dimensions,
			u_ScreenParams,
			changSize: 0.62,
			colSize: 6,
			rotAngle: 0,
			sucaiAlpha: texture,
		},
	});
}
