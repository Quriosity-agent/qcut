import { fragment } from "./seek-graph.js";
import { layerShader } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { fittedLayerVertex } from "./face-fit-layers.js";
import { faceSurfaceVertex } from "./tint-surface.js";
import { localFaceUV } from "./face-capture.js";
import { projectFacePlane, storedFaceCamera } from "./face-prop-transform.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { sceneRig, rigTransforms } from "./scene-rig.js";
import { kiraParticles } from "./face-kira.js";
import { faceLut } from "./face-gloss.js";
import type { LookDraw } from "./face-look.js";

export function gothicFlash({ seconds }: { seconds: number }) {
	return [0, 0.1, 0.2, 0.3].some(
		(offset) => seconds >= offset && (seconds - offset) % 1.5 < 0.05
	);
}

export function gothicGrid() {
	const points: number[] = [],
		indices: number[] = [];
	for (let row = 0; row < 30; row++)
		for (let column = 0; column < 30; column++) {
			const offset =
				Math.abs(Math.sin(305.3 * row + (column - 1) * 20120.54) * 43824.52) %
				1;
			if (offset > 0.4) continue;
			const bucket =
				Math.abs(Math.sin(row * 5993.34 + (column - 2) * 1080.12) * 3141.13) %
				1;
			const scale = bucket <= 0.8 ? 0.15 : bucket <= 0.9 ? 0.25 : 0.3;
			const x = (2 * column + 1 + offset) / 60,
				y = (2 * row + 1 + offset) / 60;
			const index = points.length / 4;
			// Carry the third position coordinate as the quad UV magnitude.
			points.push(
				x,
				y,
				-scale,
				scale,
				x,
				y,
				scale,
				scale,
				x,
				y,
				scale,
				-scale,
				x,
				y,
				-scale,
				-scale
			);
			indices.push(
				index,
				index + 1,
				index + 3,
				index + 1,
				index + 2,
				index + 3
			);
		}
	return {
		points: Buffer.from(Float32Array.from(points).buffer),
		indices: Buffer.from(Uint16Array.from(indices).buffer),
	};
}

function particleMask({ graph, width, height, assets }: LookDraw) {
	return graph.stage({
		vertex: faceSurfaceVertex,
		geometry: assets.mask,
		depthClear: "transparent-replace",
		inputs: { surface: -2 },
		uniforms: { canvas: [width, height] },
		source: layerShader({ body: "void main(){pixel=vec4(0.,0.,0.,1.);}" }),
	});
}

export function gothicLook(draw: LookDraw) {
	const { graph, width, height, assets, values } = draw;
	if (!assets.fit) throw new Error("Missing silver face paint.");
	const [grade = 0.6, size = 1, intensity = 1, rotation = 1] = values;
	const mask = particleMask(draw);
	const program = pairedShaders({
		vertex: assets.files[8],
		fragment: assets.files[7],
		mesh: true,
	});
	const avg = graph.stage({
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
		inputs: { image: 0 },
		uniforms: {},
		source: layerShader({
			body: "uniform sampler2D image;void main(){pixel=texture(image,vUv);}",
		}),
	});
	const stars = graph.stage({
		vertex: program.vertex
			.replace(
				"maskColor = texture2D(maskTexture,centerUv);",
				"maskColor = vec4(1.-texture(maskTexture,centerUv).a);"
			)
			.replace(
				"#define position vec3(qPos,0.)",
				"#define position vec3(qPos,abs(qUv.x))"
			)
			.replace("#define texcoord0 qUv", "#define texcoord0 sign(qUv)"),
		source: program.source,
		geometry: gothicGrid(),
		depthClear: "transparent-premultiplied",
		inputs: {
			u_NoiseTexture: -12,
			maskTexture: mask,
			avgTexture: avg,
			kiraTexture: -11,
		},
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			kiraScale: size * 2,
			u_RotateRadian: rotation * Math.PI,
			u_Freq: 1,
			kiraNum: 30,
			u_KiraEnableRandomHue: 1,
		},
	});
	let frames = 0;
	const gray = graph.stage({
		inputs: { image: 0 },
		uniforms: {},
		clock: ({ seconds }) => {
			if (seconds === 0) frames = 0;
			const amount = frames++ < 2 ? 1 : grade;
			return [amount, Number(gothicFlash({ seconds }))];
		},
		source: layerShader({
			body: `
 uniform sampler2D image;
 void main(){
 vec4 src=texture(image,vUv);
 vec3 rgb=mix(src.rgb,vec3(dot(src.rgb,vec3(.2989,.587,.114))),qClock.x);
 pixel=vec4(mix(rgb,src.a-rgb,qClock.y),src.a);
 }`,
		}),
	});
	const palette = graph.stage({
		source: faceLut.replace(
			"uniform float strength;",
			"#define strength qClock.x"
		),
		inputs: { base: gray, palette: -5 },
		uniforms: {},
		clock: () => [frames <= 2 ? 1 : grade],
	});
	const sparkle = graph.stage({
		inputs: { image: palette, stars },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D image,stars;
 void main(){
 vec4 src=texture(image,vUv);
 pixel=vec4(min(src.rgb+texture(stars,vUv).rgb,src.a),src.a);
 }`,
		}),
	});
	const ink = graph.stage({
		vertex: fittedLayerVertex,
		geometry: assets.fit,
		depthClear: "transparent-replace",
		inputs: { surface: -4, base: sparkle, powder: -9, glitter: -10 },
		uniforms: { intensity },
		source: layerShader({
			body: `
 in vec2 screenUV;
 uniform sampler2D base,powder,glitter;
 uniform float intensity;
 void main(){
 vec4 src=texture(base,screenUV),paint=texture(powder,vUv);
 vec3 rgb=src.rgb*(1.+paint.rgb-paint.a);
 pixel=vec4(rgb+(src.a-rgb)*texture(glitter,vUv).r*intensity,src.a);
 }`,
		}),
	});
	return graph.blend({ background: sparkle, foreground: ink });
}

export function haloPlane({
	width,
	height,
	camera,
	model,
}: {
	width: number;
	height: number;
	camera?: readonly number[];
	model: Float32Array;
}) {
	if (!camera) return Array<number>(9).fill(0);
	return projectFacePlane({
		width,
		height,
		camera: storedFaceCamera({ matrix: camera }),
		strip: { width: 1, height: 1 },
		placement: {
			offset: [model[12], model[13], model[14]],
			scale: [1, 1],
			local: [
				[model[0], model[1], model[2]],
				[model[4], model[5], model[6]],
				[model[8], model[9], model[10]],
			],
		},
	}).rows;
}

export function angelHalo({ graph, width, height, assets, camera }: LookDraw) {
	const [model] = rigTransforms({
		nodes: sceneRig({ bytes: assets.files[5] }),
		anchor: 7,
		ids: [9],
	});
	const source = graph.stage({
		inputs: { base: 0, halo: -11 },
		uniforms: {},
		samples: [
			{
				name: "planes",
				width: 3,
				count: 3,
				sample: () => haloPlane({ width, height, camera: camera(), model }),
			},
		],
		source: layerShader({
			body: `
${localFaceUV({ slots: 1 })}
uniform sampler2D base,halo;
void main(){
 pixel=texture(base,vUv);
 vec2 uv;
 if(!faceUV(0,uv))return;
 vec4 ring=texture(halo,uv);
 pixel=ring+pixel*(1.-ring.a);
}`,
		}),
	});
	return sceneFxaa({ graph, width, height, source });
}

export function angelLook({ base, ...draw }: LookDraw & { base: number }) {
	const { graph, width, height, values, assets, active } = draw;
	const [texture = 0.5, size = 0.5, number = 0.5, grade = 0.5] = values;
	const peak = graph.stage({
		inputs: { u_albedo: base },
		uniforms: { lowValue: 1 - texture, inputWidth: width, inputHeight: height },
		source: fragment({ bytes: assets.files[9] }),
	});
	const blur = { GlowRange: 8, baseTexWidth: width, baseTexHeight: height };
	const first = graph.stage({
		inputs: { inputImageTexture: peak },
		uniforms: { ...blur, y_indez: 7.5, u_RightBlur: 1 },
		source: fragment({ bytes: assets.files[10] }),
	});
	const bloom = graph.stage({
		inputs: { inputImageTexture: first, oriImageTexture: base },
		uniforms: { ...blur, y_indez: 1, alpha: 0.7, u_RightBlur2: 1 },
		source: fragment({ bytes: assets.files[11] }),
	});
	const graded = graph.stage({
		source: faceLut,
		inputs: { base: bloom, palette: -6 },
		uniforms: { strength: grade },
	});
	const sparkle = kiraParticles({
		graph,
		width,
		height,
		active,
		plate: graded,
		straightAlpha: true,
		vertex: assets.files[8],
		shader: assets.files[7],
		diameter: 200,
		inputs: {
			u_mask: particleMask(draw),
			u_KiraTexture: -5,
			u_NoiseTexture: -13,
			u_Input2: -12,
		},
		uniforms: {
			screenSize: [width, height],
			kira2_scale: 0.3,
			kira2_bright: 1,
			kira2_alpha: 1,
			u_KiraSizeRandomMin: 0.1,
			u_KiraSizeRandomMax: 0.9,
			u_KiraSizeEnableRandom: 1,
			Rotation: 0,
			numberIntensity: 1 - number,
			scaleSize: 2.3 * size,
			strength: 0.8 * Math.sqrt(size),
		},
	});
	return graph.stage({
		inputs: {
			inputImageTexture: sparkle,
			alphaTexture: base,
			sucaiTexture: -14,
		},
		uniforms: {
			flagFloat: 1,
			sucaiAlpha: grade,
			imageWidth: width,
			imageHeight: height,
		},
		source: fragment({ bytes: assets.files[12] }),
	});
}
