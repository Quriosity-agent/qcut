import { indexedSurface, slotGain, makeupMaterial } from "./makeup-material.js";
import { makeupAtlasLayer } from "./face-booth-paint.js";
import type { GlossProfile, GlossMaterials } from "./face-gloss.js";
import { glossLayer } from "./face-gloss-material.js";
import { pupilLayer } from "./face-pupil.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { sceneRig, type RigNode } from "./scene-rig.js";
import { fragment } from "./seek-graph.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { vertexCount } from "./tint-surface.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import type { FacePropSample } from "./face-prop-transform.js";

export function snowAtlas<T>({
	data,
	empty,
}: {
	data: readonly T[];
	empty: T;
}) {
	if (data.length !== 9) throw new Error("Incomplete snow makeup.");
	return [
		...data.slice(0, 5),
		empty,
		data[5],
		data[6],
		empty,
		...data.slice(7),
	];
}

export function snowPlayback({ speed }: { speed: number }) {
	let previous = -1,
		start = 2,
		armed = true,
		visible = false,
		sparkle = false;
	return {
		visible: () => visible,
		sparkle: () => sparkle,
		select({
			sample,
			seconds,
		}: {
			sample: FacePropSample | null;
			seconds: number;
		}) {
			if (!Number.isFinite(seconds) || seconds < 0)
				throw new RangeError("Invalid snow time.");
			if (seconds < previous) {
				start = 2;
				armed = true;
			}
			previous = seconds;
			const pupil = sample?.pupilSurface;
			const blink =
				pupil &&
				Math.max(pupil.readFloatLE(8), pupil.readFloatLE((39 * 3 + 2) * 4)) <
					0.28;
			const elapsed = seconds - start;
			if (armed && blink) {
				start = seconds;
				armed = false;
			}
			if (seconds - start > 1.2) armed = true;
			const local = (seconds * (0.5 + 1.5 * speed) * 0.8) % 1;
			const frame = Math.floor(local * 30);
			// End caps of the three 512px maps are empty 500px images. Skip
			// their compositing and keep the stream textures at the authored size.
			visible = !!sample && frame > 0 && frame < 25;
			sparkle = !!sample && elapsed < 1.875;
			const index = Math.max(0, Math.min(frame - 1, 23));
			return [
				index,
				index,
				index,
				Math.floor(local * 24),
				sparkle ? ((Math.floor(elapsed * 24) % 45) + 45) % 45 : 0,
			];
		},
	};
}

function placement({ nodes, id }: { nodes: Map<number, RigNode>; id: number }) {
	const n = nodes.get(id);
	if (!n || n.parent !== 3 || !n.scale[0] || !n.scale[1])
		throw new Error("Invalid snow sprite.");
	return [n.position[0], n.position[1], n.scale[0], n.scale[1]];
}

export function snowGraph({
	profile,
	width,
	height,
	assets,
	values,
}: {
	profile: GlossProfile;
	width: number;
	height: number;
	assets: GlossMaterials;
	values: readonly (number | undefined)[];
}) {
	if (!assets.snow || !assets.pupils) throw new Error("Missing snow sprites.");
	const [scene, blink, blur, detail] = assets.snow;
	const cycles = sceneRig({ bytes: scene }),
		eyes = sceneRig({ bytes: blink });
	const playback = snowPlayback({ speed: values[2] ?? 0.2 });
	const amount = values[0] ?? 0.85;
	const graph = layerGraph({ width, height });
	const scale = 720 / Math.min(width, height);
	const low = graph.stage({
		source: fragment({ bytes: blur }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			inputWidth: Math.floor(width * scale),
			inputHeight: Math.floor(height * scale),
		},
	});
	// The packaged filter is not in the scene link list. Only sharpening precedes the makeup.
	const sharp = graph.stage({
		source: fragment({ bytes: detail }),
		inputs: { inputImageTexture1: 0, inputImageTexture2: low },
		uniforms: { strength: (values[3] ?? 0.25) * 10, inputScale: 1 },
	});
	const material = makeupMaterial({ layout: "snow" });
	const makeup = makeupAtlasLayer({
		material,
		graph,
		width,
		height,
		images: snowAtlas<{ width: number; height: number }>({
			data: profile.images,
			empty: { width: 1, height: 1 },
		}),
		eye: assets.eye,
		mask: assets.mask,
		opacity: amount,
		source: sharp,
		atlas: -12,
	});
	const shadow = graph.stage({
		geometry: assets.mask,
		vertex: indexedSurface({ vertices: vertexCount }),
		clock: material.overlay,
		depthClear: "transparent-replace",
		inputs: { base: makeup.base, paint: -11, surface: -2 },
		uniforms: { canvas: [width, height], opacity: amount },
		source: layerShader({
			body: `
  uniform vec2 canvas;
  uniform float opacity;
  uniform sampler2D base,paint;
 flat in int faceIndex;
  void main(){
  vec4 src=texture(base,gl_FragCoord.xy/canvas);
  vec4 art=texture(paint,vec2(vUv.x,1.-vUv.y));
  float gain=opacity*${slotGain};
 pixel=vec4(src.rgb*(1.-gain*art.a)+gain*art.rgb,src.a);
  }`,
		}),
	});
	const input = graph.blend({ background: makeup.base, foreground: shadow });
	const base = pupilLayer({
		graph,
		width,
		height,
		base: input,
		geometry: assets.pupils,
		eyes: -1,
		pupils: -3,
		art: -13,
		mask: -14,
		opacity: amount,
		weights: material.iris,
	});
	const painted = glossLayer({
		graph,
		width,
		height,
		geometry: assets.geometry,
		base,
		settings: assets.settings,
		strength: 1,
		panorama: -10,
		visible: playback.visible,
	});
	const smoothed = sceneFxaa({
		graph,
		source: painted,
		width,
		height,
		underlay: 0,
	});
	graph.stage({
		inputs: { base: smoothed, flake: -8, burst: -9, surface: -3 },
		uniforms: {
			canvas: [width, height],
			stars: placement({ nodes: cycles, id: 4 }),
			leftFlash: placement({ nodes: eyes, id: 4 }),
			rightFlash: placement({ nodes: eyes, id: 5 }),
		},
		clock: () => [Number(playback.sparkle())],
		source: layerShader({
			body: `
 ${surfaceCoordinates}
 uniform sampler2D base,flake,burst;
 uniform vec2 canvas;
 uniform vec4 stars,leftFlash,rightFlash;
 vec2 eye(int i){return vec2(unpackCoord(ivec2(i,0)),canvas.y-unpackCoord(ivec2(i+1,0)));}
 vec3 sprite(sampler2D map,vec2 p,vec4 transform){
 vec2 uv=(p-transform.xy)/transform.zw/4.+.5;
 if(any(greaterThan(abs(uv-.5),vec2(.5))))return vec3(0.);
 return texture(map,vec2(uv.x,1.-uv.y)).rgb;
 }
 void main(){
 pixel=texture(base,vUv);
 vec2 a=eye(0),b=eye(117),d=b-a;
 if(length(d)<1.)return;
 vec2 p=(gl_FragCoord.xy-(a+b)*.5)*3./dot(d,d)*mat2(d,vec2(-d.y,d.x));
 p.y+=.5;vec3 color=sprite(flake,p+vec2(0.,.5),stars);
 if(qClock.x>.5)color+=sprite(burst,p,leftFlash)+sprite(burst,p,rightFlash);
 pixel.rgb+=(pixel.a-pixel.rgb)*clamp(color,0.,1.);
 }`,
		}),
	});
	return { graph, update: makeup.update, select: playback.select };
}
