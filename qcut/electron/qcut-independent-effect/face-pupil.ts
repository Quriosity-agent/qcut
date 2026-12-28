import { makeupUv } from "./makeup-uv.js";
import { indexedSurface, slotGain } from "./makeup-material.js";
import { lstatSync } from "node:fs";
import { dirname, join } from "node:path";
import { layerShader, type LayerGraph } from "./layer-composition.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import {
	faceSlots,
	faceSurfaceVertex,
	eyeVertices,
	makeupGeometry,
} from "./tint-surface.js";

export const pupilVertices = 78;
export const pupilSurface = {
	width: faceSlots * pupilVertices * 3,
	height: 1,
	stream: true,
};

export function decodePupils({
	bytes,
	count,
}: {
	bytes: Buffer;
	count: number;
}) {
	if (
		!Number.isInteger(count) ||
		count < 0 ||
		count > faceSlots ||
		bytes.length !== pupilSurface.width * 4
	)
		throw new RangeError("Unexpected pupil surface size.");
	const used = count * pupilVertices * 12;
	if (bytes.subarray(used).some((value) => value !== 0))
		throw new RangeError("Orphaned pupil surface.");
	for (let offset = 0; offset < used; offset += 4) {
		const value = bytes.readFloatLE(offset);
		const weight = offset % 12 === 8;
		if (!(weight ? value >= 0 && value <= 64 : Math.abs(value) <= 65536))
			throw new RangeError("Invalid pupil vertex.");
	}
	return bytes;
}

export function pupilFiles({ root, script }: { root: string; script: string }) {
	const files = [
		join(root, "face-iris-48.onnx"),
		join(root, "iris-mean-v1.npy"),
		...[
			"effect_iris",
			"iris_assets",
			"iris_geometry",
			"iris_infer",
			"iris_solver",
			"contacts_geometry",
			"affine_linear",
			"eye_support",
			"eye_trig",
		].map((file) => join(dirname(script), file + ".py")),
	];
	if (
		files.every((file) => lstatSync(file, { throwIfNoEntry: false })?.isFile())
	)
		return files;
}

export function pupilGeometry({
	pupil,
	cutoff,
}: {
	pupil: Buffer;
	cutoff: Buffer;
}) {
	return {
		iris: makeupGeometry({
			bytes: pupil,
			meshSlots: 5,
			stride: 6,
			copies: faceSlots,
			count: pupilVertices,
			indexCount: 342,
		}),
		mask: makeupGeometry({
			bytes: cutoff,
			meshSlots: 5,
			stride: 5,
			copies: faceSlots,
			count: eyeVertices,
			indexCount: 1002,
		}),
	};
}

const vertex = `#version 410 core
layout(location=1) in vec2 uv;
${surfaceCoordinates}
uniform vec2 canvas;
out vec2 vUv;
out float openness;
void main(){
 int start=3*gl_VertexID;
 vec2 p=vec2(unpackCoord(ivec2(start,0)),unpackCoord(ivec2(start+1,0)));
 gl_Position=vec4(p*vec2(2.,-2.)/canvas+vec2(-1.,1.),0.,1.);
 openness=unpackCoord(ivec2(start+2,0));
 vUv=uv;
}`;

interface PupilLayer {
	graph: LayerGraph;
	geometry: ReturnType<typeof pupilGeometry>;
	width: number;
	height: number;
	base: number;
	eyes: number;
	pupils: number;
	art: number;
	mask: number;
	stencil?: keyof typeof makeupUv;
	weights?: () => number[];
	reflect?: number;
	intensity?: number;
	opacity?: number;
	reflectIntensity?: number;
	reflectOpacity?: number;
	color?: number;
	blend?: "normal" | "multiply" | "screen" | "soft-light";
}

export function pupilLayer({
	graph,
	geometry,
	width,
	height,
	base,
	eyes,
	pupils,
	art,
	mask,
	stencil = "classic",
	reflect,
	weights,
	intensity = 1,
	opacity = 1,
	reflectIntensity = 1,
	reflectOpacity = 1,
	color = 0,
	blend = "normal",
}: PupilLayer) {
	const canvas = [width, height];
	const mode = {
		normal: "color",
		multiply: "color*image.rgb",
		screen: "1.-(1.-color)*(1.-image.rgb)",
		"soft-light":
			"image.rgb+(2.*color-1.)*mix(image.rgb-image.rgb*image.rgb,sqrt(image.rgb)-image.rgb,step(.5,color))",
	}[blend];
	const iris = graph.stage({
		geometry: geometry.iris,
		vertex: weights
			? indexedSurface({ vertex, vertices: pupilVertices })
			: vertex,
		clock: weights,
		depthClear: "transparent-replace",
		inputs: {
			base,
			surface: pupils,
			art,
			...(reflect !== undefined ? { shine: reflect } : {}),
		},
		uniforms: {
			canvas,
			angle: color * 2 * Math.PI,
			strength: intensity * opacity,
			...(reflect !== undefined
				? { specular: reflectIntensity * reflectOpacity }
				: {}),
		},
		source: layerShader({
			body: `
uniform sampler2D base,art;
uniform vec2 canvas;
uniform float angle,strength;
in float openness;
${weights ? "flat in int faceIndex;" : ""}
${reflect === undefined ? "" : "uniform sampler2D shine;uniform float specular;"}
void main(){
 vec4 image=texture(base,gl_FragCoord.xy/canvas);
 vec4 pigment=texture(art,vUv);
 float c=cos(angle),s=sin(angle)*.57735;
 vec3 axis=vec3(c,-s,s)+(1.-c)/3.;
 vec3 color=clamp(mat3(axis,axis.zxy,axis.yzx)*(pigment.rgb/max(.000001,pigment.a)),0.,1.);
 float gain=${weights ? slotGain : "1."};
 vec3 lit=mix(image.rgb,${mode},pigment.a*strength*gain);
 ${
		reflect === undefined
			? ""
			: `vec4 glint=texture(shine,vUv);
 lit=mix(lit,1.-(1.-lit)*(1.-glint.rgb),glint.a*specular*gain);`
 }
 pixel=vec4(mix(image.rgb,lit,openness),image.a);
}`,
		}),
	});
	const cut = graph.stage({
		geometry: geometry.mask,
		vertex: faceSurfaceVertex,
		depthClear: "transparent-replace",
		inputs: { iris, mask, surface: eyes },
		uniforms: { canvas },
		source: layerShader({
			body: `
uniform sampler2D iris,mask;
uniform vec2 canvas;
void main(){
 vec2 uv=${makeupUv[stencil].stencil};
 pixel=texture(iris,gl_FragCoord.xy/canvas)*texture(mask,vec2(uv.x,1.-uv.y)).r;
}`,
		}),
	});
	return graph.stage({
		inputs: { cut, base },
		uniforms: {},
		source: layerShader({
			body: `uniform sampler2D cut,base;
void main(){
 vec4 top=texture(cut,vUv);
 pixel=top+texture(base,vUv)*(1.-top.a);
}`,
		}),
	});
}
