import { panelSlotCount } from "./effect-landmarks.js";
import { pupilSurface } from "./face-pupil.js";
import {
	boothAssets,
	boothFinish,
	boothGrade,
	boothStreams,
	type BoothSpec,
} from "./face-booth.js";
import {
	boothContour,
	boothDistortion,
	boothPaint,
	boothPixels,
	decodeBoothArt,
} from "./face-booth-paint.js";
import { contourPass, contourTexture } from "./panel-contour.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import { liquifyAssets, type LiquifyProfile } from "./liquify-assets.js";
import { liquifyPass, liquifySurface } from "./liquify-pass.js";
import { sceneRig } from "./scene-rig.js";
import {
	projectFacePlane,
	storedFaceCamera,
	type FacePropSample,
	type Layout,
} from "./face-prop-transform.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { decodeLayerPng } from "./rgba-texture.js";
import { openTextureSequences } from "./seek-stream.js";
import {
	decodeEffectImage,
	readEffectAssets,
	type EffectAsset,
} from "./texture-asset.js";
import {
	crowdSurface,
	eyeSurface,
	faceGeometry,
	faceSurfaceVertex,
} from "./tint-surface.js";

interface Art extends EffectAsset {
	width: number;
	height: number;
}
export interface EyeMakeupProfile
	extends Omit<LiquifyProfile, "kind" | "overlay" | "stretch"> {
	kind: "face-eye-makeup";
	mask: EffectAsset;
	eye: EffectAsset;
	script: EffectAsset;
	booth?: BoothSpec;
	sticker?: EffectAsset;
	controller?: EffectAsset;
	images: readonly Art[];
}

export async function eyeMakeupAssets({
	profile,
	signal,
}: {
	profile: EyeMakeupProfile;
	signal?: AbortSignal;
}) {
	const extra = profile.booth;
	const [files, warp] = await Promise.all([
		readEffectAssets({
			profile,
			signal,
			assets: [
				profile.mask,
				profile.eye,
				profile.script,
				...profile.images,
				...(extra
					? [
							extra.scene,
							extra.controller,
							...extra.shaders,
							...extra.pupilMeshes,
						]
					: []),
				...(profile.sticker && profile.controller
					? [profile.sticker, profile.controller]
					: []),
			],
		}),
		liquifyAssets({ profile: { ...profile, kind: "face-liquify" }, signal }),
	]);
	if (!files || !warp) return;
	const end = 3 + profile.images.length;
	let placement: Layout | undefined;
	if (profile.sticker) {
		const node = sceneRig({ bytes: files[end] }).get(6);
		if (!node || node.parent !== 5)
			throw new Error("Invalid makeup sticker placement.");
		const [x, y, z] = node.position;
		placement = {
			space: "roll",
			scale: [node.scale[0], node.scale[1]],
			offset: [x, y, z],
		};
	}
	return {
		warp,
		placement,
		images: files.slice(3, end),
		booth: extra
			? boothAssets({ spec: extra, files: files.slice(end) })
			: undefined,
		art: profile.images,
		mask: faceGeometry({ bytes: files[0], crowd: true }),
		eye: faceGeometry({ bytes: files[1], eyes: true }),
	};
}

type Assets = NonNullable<Awaited<ReturnType<typeof eyeMakeupAssets>>>;
interface Options {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}

async function decodeArt({
	bytes,
	image,
	signal,
}: {
	bytes: Buffer;
	image: Art;
	signal: AbortSignal;
}) {
	const { width, height } = image;
	if (bytes[25] === 6)
		return decodeLayerPng({ png: bytes, width, height, signal });
	const rgba = await decodeEffectImage({
		bytes,
		pixels: width * height,
		signal,
	});
	if (bytes[25] === 3) {
		for (let i = 0; i < rgba.length; i += 4) {
			const factor = rgba[i + 3] + 1;
			for (let k = i; k < i + 3; k++) rgba[k] = (rgba[k] * factor) >> 8;
		}
	}
	return rgba;
}

function paint({
	graph,
	width,
	height,
	geometry,
	eye,
	source,
	opacity,
	images,
}: {
	graph: LayerGraph;
	width: number;
	height: number;
	geometry: Assets["mask"];
	eye: boolean;
	source: number;
	opacity: number;
	images: number[];
}) {
	const inputs: Record<string, number> = {
		base: source,
		surface: eye ? -1 : -2,
	};
	const samplers = images.map((image, i) => {
		const name = "art" + i;
		inputs[name] = image;
		return name;
	});
	const body = samplers
		.map((sampler, i) => {
			const soft = !eye && i === images.length - 1;
			const weight = !eye && !soft ? "*.85" : "";
			return `tint(texture(${sampler},uv)*opacity${weight},${soft});`;
		})
		.join("\n");
	const pass = graph.stage({
		vertex: faceSurfaceVertex,
		geometry,
		depthClear: "transparent-replace",
		inputs,
		uniforms: { canvas: [width, height], opacity },
		source: layerShader({
			body: `
uniform sampler2D base,${samplers.join(",")};
uniform vec2 canvas;
uniform float opacity;
vec3 softLight(vec3 a,vec3 b){
 vec3 w=2.*b-1.;
 return a+w*mix(a-a*a,sqrt(a)-a,step(vec3(0.),w));
}
void tint(vec4 material,bool soft){
 vec3 a=clamp(pixel.rgb/max(pixel.a,1e-6),0.,1.);
 vec3 b=clamp(material.rgb/max(material.a,1e-6),0.,1.);
 pixel.a+=material.a*(1.-pixel.a);
 pixel.rgb=pixel.a*mix(a,soft?softLight(a,b):a*b,material.a);
 pixel=round(pixel*255.)/255.;
}
void main(){
 pixel=texture(base,gl_FragCoord.xy/canvas);
 vec2 st=${eye ? "vUv*vec2(2.22222209,4.347826)+vec2(-.611111104,-1.91304302)" : "vUv"};
 vec2 uv=vec2(st.x,1.-st.y);
 ${body}
}`,
		}),
	});
	return graph.stage({
		inputs: { sourceImage: source, passImage: pass },
		uniforms: {},
		source: layerShader({
			body: `
uniform sampler2D sourceImage,passImage;
void main(){
 pixel=texture(passImage,vUv);
 if(pixel.a==0.)pixel=texture(sourceImage,vUv);
}`,
		}),
	});
}

export function eyeMakeupGraph({
	width,
	height,
	values,
	assets,
}: Options & { assets: Assets }) {
	const graph = layerGraph({ width, height });
	const opacity = values[0] ?? 0.8;
	const mix = values[1] ?? (assets.booth ? 0.8 : 0.6);
	if (![opacity, mix].every((n) => n >= 0 && n <= 1))
		throw new RangeError("Invalid makeup intensity.");
	const start = assets.placement ? -6 : -5;
	const iris = assets.booth
		? 0
		: paint({
				graph,
				width,
				height,
				geometry: assets.eye,
				eye: true,
				source: 0,
				opacity,
				images: [start],
			});
	const distortion = assets.booth ? (values[4] ?? 0.7) : 1;
	const color = assets.booth
		? boothPaint({
				graph,
				base: boothGrade({
					graph,
					width,
					height,
					assets: assets.booth,
					values,
				}),
				width,
				height,
				images: assets.art,
				eye: assets.eye,
				mask: assets.mask,
				opacity: mix,
				pupil: assets.booth.pupil,
			})
		: undefined;
	const makeup =
		color?.base ??
		paint({
			graph,
			width,
			height,
			geometry: assets.mask,
			eye: false,
			source: iris,
			opacity,
			images: assets.images.slice(1).map((_, i) => start - i - 1),
		});
	if (!assets.warp.contour) throw new Error("Missing makeup contour.");
	const contour = contourPass({
		graph,
		width,
		height,
		count: panelSlotCount,
		source: makeup,
		surface: -4,
		indices: assets.warp.contour,
	});
	const warp = liquifyPass({
		graph,
		width,
		height,
		slots: panelSlotCount,
		source: contour.output,
		surface: -3,
		...assets.warp,
		actions: assets.booth
			? boothDistortion({ actions: assets.warp.actions, distortion })
			: assets.warp.actions,
	});
	const attach = assets.booth
		? boothFinish({
				graph,
				source: warp.output,
				width,
				height,
				assets: assets.booth,
				values,
			})
		: undefined;
	const blank = Array<number>(9).fill(0);
	let plane: readonly number[] = blank;
	if (assets.placement)
		graph.stage({
			inputs: { base: warp.output, art: -5 },
			uniforms: { sticker: mix },
			samples: [{ name: "rows", width: 3, count: 3, sample: () => plane }],
			source: layerShader({
				body: `
uniform sampler2D base,art;
uniform vec3 rows[3];
uniform float sticker;
void main(){
 pixel=texture(base,vUv);
 vec3 p=vec3(vUv*2.-1.,1.);
 float z=dot(rows[2],p);
 if(z<=0.)return;
 vec2 local=vec2(dot(rows[0],p),dot(rows[1],p))/z;
 if(any(greaterThan(abs(local),vec2(1.))))return;
 vec4 layer=texture(art,vec2(.5,-.5)*local+.5)*sticker;
 pixel=layer+(1.-layer.a)*pixel;
}`,
			}),
		});
	function update({
		sample,
		seconds,
	}: {
		sample: FacePropSample | null;
		seconds: number;
	}) {
		attach?.({ sample });
		color?.update({
			surface: sample?.maskSurface,
			styles: sample?.makeupStyles,
		});
		plane =
			sample?.camera && assets.placement && seconds >= 2 / 30
				? projectFacePlane({
						width,
						height,
						placement: assets.placement,
						strip: { width: 500, height: 500 },
						camera: storedFaceCamera({ matrix: sample.camera }),
					}).rows
				: blank;
		return {
			distortion: warp.encode({ sample }),
			contour: boothContour({ buffer: contour.encode({ sample }), distortion }),
		};
	}
	return { graph, update };
}

export async function openEyeMakeup({
	profile,
	width,
	height,
	values,
	signal,
	readFace,
}: Options & {
	profile: EyeMakeupProfile;
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets, streams] = await Promise.all([
		lumiBinary(),
		eyeMakeupAssets({ profile, signal }),
		openTextureSequences({
			profile: profile.booth
				? {
						...profile,
						streams: boothStreams({ streams: profile.streams, width, height }),
					}
				: profile,
			width,
			height,
			signal,
		}),
	]);
	if (!assets || !!(profile.sticker || profile.booth) !== !!streams)
		throw new Error("Missing eye makeup assets.");
	const { graph, update } = eyeMakeupGraph({ width, height, values, assets });
	const pixels = await Promise.all(
		profile.images.map((image, i) =>
			(profile.booth ? decodeBoothArt : decodeArt)({
				bytes: assets.images[i],
				image,
				signal,
			})
		)
	);
	const art = profile.booth
		? boothPixels({ images: profile.images, pixels })
		: {
				textures: profile.images.map(({ width, height }) => ({
					width,
					height,
				})),
				pixels,
			};
	const blankPupil = profile.booth
		? Buffer.alloc(pupilSurface.width * 4)
		: undefined;
	const emptyEyes = Buffer.alloc(eyeSurface.width * 4);
	const emptyMask = Buffer.alloc(crowdSurface.width * 4);
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			textures: [
				eyeSurface,
				crowdSurface,
				{ ...liquifySurface, height: panelSlotCount * 2 },
				{ ...contourTexture, height: panelSlotCount },
				...(streams?.textures ?? []),
				...(profile.booth ? [pupilSurface] : []),
				...art.textures,
			],
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
		},
		pixels: [...art.pixels, ...graph.geometry],
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const mask = sample?.maskSurface ?? emptyMask;
			const eyes = sample?.eyeSurface ?? emptyEyes;
			if (mask.length !== emptyMask.length || eyes.length !== emptyEyes.length)
				throw new Error("Invalid makeup geometry.");
			const { distortion, contour } = update({ sample, seconds });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const sticker = await streams?.prepare({
				seconds: profile.booth ? seconds : Math.max(seconds - 2 / 30, 0),
				timing,
			});
			return [
				timing,
				Buffer.of(1),
				eyes,
				Buffer.of(1),
				mask,
				Buffer.of(1),
				distortion,
				Buffer.of(1),
				contour,
				...(sticker?.slice(1) ?? []),
				...(blankPupil
					? [Buffer.of(1), sample?.pupilSurface ?? blankPupil]
					: []),
			];
		},
	});
}
