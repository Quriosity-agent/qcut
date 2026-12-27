import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
} from "./face-prop-transform.js";
import { rotate } from "./face-rotation.js";
import type { LayerGraph } from "./layer-composition.js";
import type { Geometry } from "./layer-vertex.js";
import { rigLighting, rigSurface } from "./rig-optics.js";
import { cameraTransforms, rigTransforms, type RigNode } from "./scene-rig.js";
import { scenePlanes } from "./scene-sticker.js";
import { fragment } from "./seek-graph.js";
import { streamIndex } from "./seek-stream.js";
import { advancedSequenceTime } from "./sequence-motion.js";

interface Canvas {
	width: number;
	height: number;
}
interface Frame {
	sample: FacePropSample | null;
	seconds: number;
}

export function glassesTiming({
	seconds,
	frameRate,
}: {
	seconds: number;
	frameRate: number;
}) {
	const elapsed = advancedSequenceTime({ seconds, frameRate });
	const duration = 35 / 16;
	const phase = elapsed % duration;
	const frame = streamIndex({ seconds: phase, fps: 16, frames: 35 });
	return {
		opacity: Math.min(
			1,
			3 * Math.abs(Math.sin(((phase - 0.1) / duration) * Math.PI))
		),
		tile: streamIndex({ seconds, fps: 25, frames: 16, indexed: true }),
		strip: frame < 15 ? 0 : frame < 25 ? 1 : -1,
		indices: [
			frame < 15 ? frame : 0,
			frame >= 15 && frame < 25 ? frame - 15 : 0,
			frame,
		],
	};
}

function glassesShader({ bytes }: { bytes: Buffer }) {
	const source = rigSurface({
		bytes,
		clip: `
 if(qClock.w<0.)discard;
 if(part==0){pixel=vec4(0.);return;}
 // The rim uses a source-color blend factor in a transparent target.
 if(part==1){renderPart(); pixel*=pixel;return;}
 if(part==2){
  vec2 tile=vec2(mod(qClock.w,4.),floor(qClock.w/4.));
  pixel=texture(lenses,(uv+tile)*.25)*1.5;
  return;
 }`,
	});
	return source
		.replace(
			"uniform float rigDraw;",
			"uniform vec4 qClock; uniform sampler2D lenses;"
		)
		.replaceAll("g_vary_WorldPosition", "varWorldPosition")
		.replaceAll("g_vary_WorldNormal", "varWorldNormal")
		.replaceAll("g_vary_uv0", "uv")
		.replaceAll("u_DirLightsDirection[0]", "qClock.xyz");
}

function graphics({
	width,
	height,
	nodes,
	shift,
}: Canvas & { nodes: ReadonlyMap<number, RigNode>; shift: number }) {
	const [caption] = rigTransforms({ nodes, anchor: 6, ids: [19] });
	const [burst] = rigTransforms({ nodes, anchor: 7, ids: [8] });
	const cameraZ = nodes.get(4)?.position[2];
	if (!cameraZ) throw new Error("Missing glasses projection.");
	const label = projectFacePlane({
		width,
		height,
		verticalFov: true,
		camera: {
			axes: rotate({}),
			origin: [caption[12], caption[13], caption[14] - cameraZ],
		},
		placement: {
			offset: [0, 0, 0],
			scale: [caption[0], caption[5]],
			stretch: true,
			clipY: shift,
		},
		strip: { width: 337, height: 193 },
	});
	return ({
		sample,
		strip,
	}: {
		sample: FacePropSample | null;
		strip: number;
	}) => {
		const planes = Array<number>(27).fill(0);
		planes.splice(18, 9, ...label.rows);
		if (sample?.camera && strip >= 0) {
			const effect = projectFacePlane({
				width,
				height,
				camera: storedFaceCamera({ matrix: sample.camera }),
				placement: {
					offset: [burst[12], burst[13], burst[14]],
					scale: [burst[0], burst[5]],
					stretch: true,
				},
				strip: { width: 300, height: strip === 0 ? 300 : 158 },
			});
			planes.splice(strip * 9, 9, ...effect.rows);
		}
		return planes;
	};
}

export function beatGlasses({
	graph,
	geometry,
	vertex,
	lens,
	width,
	height,
	materials,
	sample,
	nodes,
	values,
	frameRate,
}: Canvas & {
	graph: LayerGraph;
	geometry: Geometry & { depthWriteIndices: number };
	vertex: string;
	lens: number[];
	materials: Buffer[];
	sample: () => Float32Array;
	nodes: ReadonlyMap<number, RigNode>;
	values: readonly (number | undefined)[];
	frameRate: number;
}) {
	if (materials.length !== 3) throw new Error("Missing glasses materials.");
	const [material, shade, composite] = materials;
	const [color = 0.8, vertical] = values;
	const shift = vertical === undefined ? 0.5 : 2 * (vertical - 0.5);
	const graphic = graphics({ width, height, nodes, shift });
	const light = rigTransforms({ nodes, anchor: 7, ids: [11] });
	let opacity = 0;
	let clock = [0, 0, 0, -1];
	const foreground = graph.stage({
		geometry,
		vertex,
		depthClear: "transparent-replace",
		inputs: { attributesImage: -1, u_AlbedoTexture: -2, lenses: -3 },
		uniforms: {
			lens,
			alpha: 1,
			u_DirLightNum: 1,
			"u_DirLightsEnabled[0]": 1,
			"u_DirLightsColor[0]": [1, 1, 1],
			"u_DirLightsIntensity[0]": 1,
			u_WorldSpaceCameraPos: [0, 0, 40, 0],
			...rigLighting({
				material,
				keys: [
					"ShadowColor",
					"SpecularColor",
					"RimColor",
					"RampThreshold",
					"RampSmooth",
					"SpecularShininess",
					"SpecularSmooth",
					"RimThreshold",
					"RimSmooth",
				],
			}),
		},
		source: glassesShader({ bytes: shade }),
		clock: () => clock,
		samples: [{ name: "transforms", width: 4, count: 9, sample }],
	});
	const graphicsLayer = scenePlanes({
		graph,
		count: 3,
		images: 3,
		start: 3,
		original: null,
	});
	graph.stage({
		inputs: {
			u_EdgeBloom: foreground,
			u_SrcTex: 0,
			u_InputTex: graphicsLayer.output,
		},
		uniforms: { stron: color },
		source: fragment({ bytes: composite, replace: { uniAlpha: "qClock.x" } }),
		clock: () => [opacity],
	});
	return ({ sample, seconds }: Frame) => {
		const timing = glassesTiming({ seconds, frameRate });
		opacity = timing.opacity;
		if (sample?.camera) {
			const rows = cameraTransforms({ camera: sample.camera, local: light });
			clock = [-rows[2], -rows[6], -rows[10], timing.tile];
		} else clock = [0, 0, 0, -1];
		graphicsLayer.update({ planes: graphic({ sample, strip: timing.strip }) });
		return timing.indices;
	};
}
