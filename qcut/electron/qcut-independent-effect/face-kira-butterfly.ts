import { kiraParticles, type KiraMaterial } from "./face-kira.js";
import { faceCoverage } from "./face-mask.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment } from "./seek-graph.js";

export function butterflyGlitter(surface: KiraMaterial) {
	const { graph, width, height, shaders, controls } = surface;
	if (shaders.length !== 13 || controls.length !== 5)
		throw new Error("Incomplete butterfly material.");
	const [
		mask,
		filter,
		edgeVertex,
		edge,
		blurVertex,
		blur,
		merge,
		orton,
		grain,
		shift,
		vertex,
		shader,
		blend,
	] = shaders;
	const [intensity, number, opacity, x, y] = controls;
	const face = faceCoverage({ ...surface, mask });
	const grade = (input: number, lut: number, strength: number) =>
		graph.stage({
			source: fragment({ bytes: filter }),
			inputs: { u_src: input, u_lut: lut },
			uniforms: { u_intensity: strength },
		});
	const base = grade(0, -4, intensity);
	const edges = graph.stage({
		...pairedShaders({ vertex: edgeVertex, fragment: edge }),
		inputs: { srcTex: base, matting: -2 },
		uniforms: {
			recScreenWidth: 2 / width,
			recScreenHight: 2 / height,
			edgeRange: 0.5,
			fackEdgeInt: 0,
		},
	});
	const kernel = pairedShaders({ vertex: blurVertex, fragment: blur });
	const soften = ({ source, range }: { source: number; range: number }) => {
		let stage = source;
		for (const radius of [range * 2, range]) {
			for (const horizontal of [true, false]) {
				stage = graph.stage({
					...kernel,
					width: Math.ceil(width / 2),
					height: Math.ceil(height / 2),
					inputs: { srcTex: stage },
					uniforms: {
						recScreenWidth: horizontal ? 2 / width : 0,
						recScreenHight: horizontal ? 0 : 2 / height,
						blurRange: radius,
					},
				});
			}
		}
		return stage;
	};
	const glow = graph.stage({
		source: fragment({ bytes: merge }),
		inputs: { baseTex: base, edgeTex: soften({ source: edges, range: 1 }) },
		uniforms: { edgeInt: 0.8, cutoff: 0.85, bloomInt: 3 },
	});
	const soft = graph.stage({
		source: fragment({ bytes: orton }),
		inputs: {
			baseTex: base,
			edgedTex: glow,
			bluredTex: soften({ source: glow, range: 1.5 }),
		},
		uniforms: { softenInt: 0.45, sharpenInt: 1, geInt: 0.8 },
	});
	const texture = graph.stage({
		source: fragment({ bytes: grain }),
		inputs: { u_albedo: grade(soft, -5, 1), grain_texture: -6 },
		uniforms: {
			u_max: 2.3,
			v_max: 4.1,
			ratio: 0.3,
			random_x1: 0.17,
			random_y1: 0.56,
		},
	});
	const plate = graph.stage({
		source: fragment({ bytes: shift, replace: { scale: "qClock.x" } }),
		inputs: { inputImageTexture: texture },
		uniforms: {},
		clock: ({ seconds }) => [(1 - (seconds % 1)) * 0.1],
	});
	const stars = kiraParticles({
		...surface,
		plate,
		vertex,
		// The original fragment leaves the smallest point band unwritten.
		shader: Buffer.from(
			shader
				.toString()
				.replace(
					/void main\s*\(\s*\)\s*\{/,
					"void main(){ if(weight_kira<=.0005) discard;"
				)
		),
		diameter: 200,
		inputs: {
			u_mask: face,
			u_NoiseTexture: -7,
			u_Input: -8,
			u_KiraTexture: -9,
		},
		uniforms: {
			u_KiraSizeEnableRandom: 1,
			u_KiraSizeRandomMin: 0.1,
			u_KiraSizeRandomMax: 0.9,
			speed: [1, 1, 1, 1],
			imageWidth: 720,
			original_size: 720,
			screenSize: [width / height, 1],
			kira1_scale: 1,
			scaleSize: 1.325,
			numberIntensity: 1 - number,
			kira1_bright: 0.5,
			kira2_bright: 1,
			kira3_bright: 1,
			kira1_alpha: 0.7,
		},
	});
	const span = Math.max(width, height);
	graph.stage({
		source: fragment({ bytes: blend }).replace(
			"#define v_uv1 vUv",
			"#define v_uv1 ((vUv-.5)*vec2(1.,-1.)*size+.5-offset)\nuniform vec2 size,offset;"
		),
		inputs: { _BaseTex: stars, _MainTex: -10 },
		uniforms: {
			size: [width / span, height / span],
			offset: [(x * height) / (2 * span), (y * height) / (2 * span)],
			u_opacity: opacity,
		},
	});
}
