import { cameraSkinBackend } from "./camera-skin.js";
import { facePlanes, localFaceUV, panelSubjects } from "./face-capture.js";
import { fitGeometry } from "./face-fit.js";
import { fittedLayerVertex } from "./face-fit-layers.js";
import type { FacePropSample, Layout } from "./face-prop-transform.js";
import { fitSurface } from "./fitting-stream.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { liquifyAssets, type LiquifyProfile } from "./liquify-assets.js";
import { liquifyPass, liquifySurface } from "./liquify-pass.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { createSkinPlane } from "./portrait-skin-plane.js";
import { decodeLayerPng } from "./rgba-texture.js";
import { sceneRig } from "./scene-rig.js";
import {
	decodeEffectImage,
	readEffectAssets,
	type EffectAsset,
} from "./texture-asset.js";
import {
	crowdSurface,
	faceGeometry,
	faceSurfaceVertex,
} from "./tint-surface.js";

export interface SkinPrintProfile
	extends Omit<LiquifyProfile, "kind" | "overlay" | "stretch"> {
	kind: "face-skin-print";
	mesh: EffectAsset;
	mask: EffectAsset;
	shoulder: EffectAsset;
	scripts: readonly EffectAsset[];
	images: readonly (EffectAsset & { width: number; height: number })[];
}

export async function skinPrintAssets({
	profile,
	signal,
}: {
	profile: SkinPrintProfile;
	signal?: AbortSignal;
}) {
	if (!cameraSkinBackend()) return;
	const [files, warp] = await Promise.all([
		readEffectAssets({
			profile,
			signal,
			assets: [
				profile.mesh,
				profile.mask,
				profile.shoulder,
				...profile.images,
				...profile.scripts,
			],
		}),
		liquifyAssets({ profile: { ...profile, kind: "face-liquify" }, signal }),
	]);
	if (!files || !warp || profile.images.length !== 3) return;
	const scene = sceneRig({ bytes: files[2] });
	const placements: Layout[] = [7, 9, 11].map((id) => {
		const node = scene.get(id);
		if (!node || node.parent !== id - 1)
			throw new Error("Invalid shoulder hierarchy.");
		const [x, y, z] = node.position;
		return {
			space: "roll",
			scale: [node.scale[0], node.scale[1]],
			offset: [x, y, z],
		};
	});
	return {
		warp,
		placements,
		images: files.slice(3, 6),
		geometry: fitGeometry({ bytes: files[0] }),
		mask: faceGeometry({ bytes: files[1], crowd: true }),
	};
}

type Assets = NonNullable<Awaited<ReturnType<typeof skinPrintAssets>>>;
interface Options {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}

const slots = 3;
export function skinPrintGraph({
	width,
	height,
	values,
	assets,
}: Options & { assets: Assets }) {
	const opacity = values[0] ?? 1;
	if (!(opacity >= 0 && opacity <= 1))
		throw new RangeError("Invalid print opacity.");
	const graph = layerGraph({ width, height });
	const exclusion = graph.stage({
		vertex: faceSurfaceVertex,
		geometry: assets.mask,
		depthClear: "transparent-replace",
		inputs: { surface: -4, mask: -9 },
		uniforms: { canvas: [width, height] },
		source: layerShader({
			body: `
uniform sampler2D mask;
void main(){ pixel=texture(mask,vec2(vUv.x,1.-vUv.y)); }
`,
		}),
	});
	const [first, second, third] = assets.placements.map((_, slot) =>
		graph.stage({
			vertex: fittedLayerVertex,
			geometry: assets.geometry,
			depthClear: "transparent-replace",
			inputs: { base: 0, surface: -1 - slot, dye: -7 },
			uniforms: { opacity },
			source: layerShader({
				body: `
in vec2 screenUV;
uniform sampler2D base,dye;
uniform float opacity;
void main(){
 vec4 bg=texture(base,screenUV);
 vec4 ink=texture(dye,vUv)*opacity;
 vec3 tint=mix(vec3(1.),ink.rgb/(ink.a+.0001),ink.a);
 pixel=vec4(bg.rgb*tint/(bg.a+.0001),1.)*bg.a;
}`,
			}),
		})
	);
	let planes: number[] = Array(slots * 9).fill(0);
	const composite = graph.stage({
		inputs: {
			base: 0,
			first,
			second,
			third,
			exclusion,
			skin: -5,
			printArt: -8,
		},
		uniforms: { opacity },
		samples: [
			{ name: "planes", width: 3, count: slots * 3, sample: () => planes },
		],
		source: layerShader({
			body: `
uniform sampler2D base,first,second,third,exclusion,skin,printArt;
uniform float opacity;
${localFaceUV({ slots })}
void main(){
 pixel=texture(third,vUv);
 if(pixel.a==0.)pixel=texture(second,vUv);
 if(pixel.a==0.)pixel=texture(first,vUv);
 if(pixel.a==0.)pixel=texture(base,vUv);
 float mask=texture(skin,vec2(vUv.x,1.-vUv.y)).a*(1.-texture(exclusion,vUv).r);
 for(int slot=0;slot<3;slot++){
  vec2 uv;
  if(faceUV(3*slot,uv))pixel.rgb*=mix(vec3(1.),texture(printArt,uv).rgb,mask*opacity);
 }
}`,
		}),
	});
	// All three subjects take prints, but only slot zero receives the authored distortion.
	const warp = liquifyPass({
		graph,
		width,
		height,
		slots: 1,
		source: composite,
		surface: -6,
		...assets.warp,
	});
	const empty = Buffer.alloc(fitSurface.width * fitSurface.height * 4);
	const clearMask = Buffer.alloc(crowdSurface.width * 4);
	function update({ sample }: { sample: FacePropSample | null }) {
		const frame = { sample, width, height };
		planes = facePlanes({
			...frame,
			slots,
			strip: { width: 720, height: 720 },
			layout: ({ slot }) => assets.placements[slot],
		});
		const subjects = panelSubjects(frame);
		const faces = assets.placements.map(
			(_, slot) => subjects[slot]?.fitted?.positions ?? empty
		);
		const mask = sample?.maskSurface ?? clearMask;
		if (
			mask.length !== clearMask.length ||
			faces.some((face) => face.length !== empty.length)
		)
			throw new Error("Invalid print surfaces.");
		return { faces, mask, distortion: warp.encode({ sample }) };
	}
	return { graph, update };
}

export async function openSkinPrint({
	profile,
	width,
	height,
	values,
	signal,
	readFace,
}: Options & {
	profile: SkinPrintProfile;
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		skinPrintAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing skin print assets.");
	const { graph, update } = skinPrintGraph({ width, height, values, assets });
	const pixels = await Promise.all(
		profile.images.map(({ width: w, height: h }, index) => {
			const bytes = assets.images[index];
			return bytes[25] === 6
				? decodeLayerPng({
						png: bytes,
						width: w,
						height: h,
						signal,
						premultiply: true,
					})
				: decodeEffectImage({ bytes, pixels: w * h, signal });
		})
	);
	const skin = createSkinPlane({ width, height });
	const worker = openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [...pixels, ...graph.geometry],
		material: {
			textures: [
				...assets.placements.map(() => fitSurface),
				crowdSurface,
				skin.texture,
				{ ...liquifySurface, height: 2 },
				...profile.images.map(({ width, height }) => ({ width, height })),
			],
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
		},
		prepare: async ({ input, seconds, duration }) => {
			const [sample, matte] = await Promise.all([
				readFace({ input, seconds }),
				skin.prepare({ input }),
			]);
			signal.throwIfAborted();
			const { faces, mask, distortion } = update({ sample });
			const timing = graph.timing({ seconds, duration, time: seconds });
			return [
				timing,
				...[...faces, mask, matte, distortion].flatMap((bytes) => [
					Buffer.of(1),
					bytes,
				]),
			];
		},
	});
	return {
		...worker,
		async close() {
			await Promise.all([worker.close(), skin.close()]);
		},
	};
}
