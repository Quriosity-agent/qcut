import { makeupMaterial } from "./makeup-material.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { snowGraph, snowAtlas } from "./face-snow.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { fitGeometry } from "./face-fit.js";
import { fittedLayerVertex } from "./face-fit-layers.js";
import {
	glossLayer,
	litSurface,
	lightingSurface,
	reflectionValues,
} from "./face-gloss-material.js";
import {
	boothPixels,
	decodeBoothArt,
	makeupAtlasLayer,
} from "./face-booth-paint.js";
import { eyeSurface, crowdSurface, faceGeometry } from "./tint-surface.js";
import { pupilLayer, pupilSurface, pupilGeometry } from "./face-pupil.js";
import {
	layerGraph,
	layerShader,
	type LayerGraph,
} from "./layer-composition.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { surfaceCoordinates } from "./surface-coordinates.js";
import { readEffectAssets, type EffectAsset } from "./texture-asset.js";
import { openTextureSequences } from "./seek-stream.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

interface Artwork extends EffectAsset {
	width: number;
	height: number;
}
export interface GlossProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-gloss";
	layout: "scar" | "tears" | "snow";
	snow?: readonly EffectAsset[];
	requiresMatte: false;
	mesh: EffectAsset;
	eye: EffectAsset;
	face: EffectAsset;
	material: EffectAsset;
	script: EffectAsset;
	makeup: EffectAsset;
	env: Artwork;
	images: readonly Artwork[];
	layers: readonly Artwork[];
	clock?: EffectAsset;
	coverage?: EffectAsset;
	pupils?: readonly EffectAsset[];
}
export async function glossAssets({
	profile,
	signal,
}: {
	profile: GlossProfile;
	signal?: AbortSignal;
}) {
	const scar = profile.layout === "scar";
	const snow = profile.layout === "snow";
	const {
		mesh,
		eye,
		face,
		material,
		script,
		makeup,
		pupils,
		clock,
		coverage,
		layers,
		env,
		images,
	} = profile;
	if (
		snow &&
		(!clock ||
			!pupils ||
			pupils.length !== 2 ||
			layers.length !== 0 ||
			images.length !== 9 ||
			profile.streams.length !== 5 ||
			profile.snow?.length !== 4)
	)
		return;
	if (
		!snow &&
		(scar
			? !pupils ||
				pupils.length !== 2 ||
				layers.length !== 3 ||
				images.length !== 13 ||
				profile.streams.length !== 0
			: !clock ||
				!coverage ||
				layers.length !== 0 ||
				images.length !== 11 ||
				profile.streams.length !== 3)
	)
		return;
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			mesh,
			eye,
			face,
			material,
			script,
			makeup,
			...(pupils ?? []),
			...(clock && coverage ? [clock, coverage] : []),
			...(snow && clock ? [clock, ...(profile.snow ?? [])] : []),
			...layers,
			env,
			...images,
		],
	});
	if (!files) return;
	return {
		geometry: fitGeometry({ bytes: files[0], sealed: snow }),
		eye: faceGeometry({ bytes: files[1], eyes: true }),
		mask: faceGeometry({ bytes: files[2], crowd: true }),
		settings: reflectionValues({ bytes: files[3] }),
		pupils:
			scar || snow
				? pupilGeometry({ pupil: files[6], cutoff: files[7] })
				: undefined,
		coverage:
			scar || snow ? undefined : fitGeometry({ bytes: files[7], sealed: true }),
		snow: snow ? files.slice(9, 13) : undefined,
		images: files.slice(snow ? 13 : 8),
	};
}
export type GlossMaterials = NonNullable<
	Awaited<ReturnType<typeof glossAssets>>
>;
interface Size {
	width: number;
	height: number;
}

export const faceLut = layerShader({
	body: `
uniform sampler2D base,palette;
uniform float strength;
vec3 grade(vec3 p,float b){
 vec2 tile=vec2(mod(b,8.),floor(b/8.));
 return texture(palette,tile/8.+(p.rg+.5)/512.).rgb;
}
void main(){
 vec4 src=texture(base,vUv);
 vec3 rgb=src.rgb/(src.a+.0001);
 vec3 p=rgb*63.;
 vec3 filtered=mix(grade(p,floor(p.b)),grade(p,ceil(p.b)),fract(p.b));
 pixel=vec4(mix(rgb,filtered,strength)*src.a,src.a);
}
`,
});

function shadeFace({
	graph,
	geometry,
	base,
	scar,
	width,
	height,
	opacity,
}: {
	graph: LayerGraph;
	geometry: GlossMaterials["geometry"];
	base: number;
	scar: boolean;
	opacity: number;
} & Size) {
	const detail = scar
		? `
 vec4 stain=texture(ink,vUv);
 color=color*(1.-stain.a)+stain.rgb;
 vec4 rouge=texture(shadow,vUv);
 color*=1.+opacity*(rouge.rgb-rouge.a);
 `
		: `
 float alpha=texture(cutout,vUv).r;
 if(alpha>0.){
 vec2 p=gl_FragCoord.xy*vec2(1.,-1.)+vec2(0.,canvas.y);
 int at=abs(p.x-eyeAt(0).x)<abs(p.x-eyeAt(39).x)?0:39;
 vec2 center=eyeAt(at);
 float radius=max(length(eyeAt(at+1)-center),1.);
 vec2 local=(p-center)*vec2(1.,-1.)/(2.4*radius);
 vec3 normal=normalize(vec3(local,sqrt(max(1.-dot(local,local),0.))));
 vec3 ray=reflect(vec3(0.,0.,-1.),normal);
 vec2 uv=vec2(fract(atan(ray.x,-ray.z)/6.2831853-.25),acos(clamp(ray.y,-1.,1.))/4.712389);
 color=mix(color,texture(glint,uv).rgb,alpha);
 }
 `;
	const reflection = scar
		? ""
		: `
 ${surfaceCoordinates}
 uniform sampler2D cutout,glint;
 uniform vec2 canvas;
 vec2 eyeAt(int index){
 return vec2(unpackCoord(ivec2(3*index,0)),unpackCoord(ivec2(3*index+1,0)));
 }
 `;
	const overlay = graph.stage({
		geometry,
		vertex: fittedLayerVertex,
		depthClear: "transparent-replace",
		inputs: {
			surface: -4,
			base,
			...(scar
				? { ink: -11, shadow: -14 }
				: { cutout: -11, glint: -12, iris: -3 }),
		},
		uniforms: { opacity, ...(scar ? {} : { canvas: [width, height] }) },
		source: layerShader({
			body: `
 in vec2 screenUV;
 uniform sampler2D base;
 uniform float opacity;
 ${scar ? "uniform sampler2D ink,shadow;" : reflection.replace("sampler2D surface;", "sampler2D iris;").replace("texelFetch(surface,", "texelFetch(iris,")}
 void main(){
 vec4 src=texture(base,screenUV);
 vec3 color=src.rgb;
 ${detail}
 pixel=vec4(color,src.a);
 }
 `,
		}),
	});
	return graph.blend({ background: base, foreground: overlay });
}

export function glossGraph({
	profile,
	width,
	height,
	assets,
	values,
}: {
	profile: GlossProfile;
	assets: GlossMaterials;
	values: readonly (number | undefined)[];
} & Size) {
	if (profile.layout === "snow")
		return snowGraph({ profile, width, height, assets, values });
	const graph = layerGraph({ width, height });
	const scar = profile.layout === "scar";
	const amount = values[scar ? 1 : 0] ?? 0.8;
	const filter = values[scar ? 0 : 1] ?? 0.8;
	const input = graph.stage({
		source: faceLut,
		inputs: { base: 0, palette: -9 },
		uniforms: { strength: filter },
	});
	const makeup = makeupAtlasLayer({
		material: scar ? makeupMaterial({ layout: "scar" }) : undefined,
		graph,
		width,
		height,
		images: profile.images,
		eye: assets.eye,
		mask: assets.mask,
		opacity: amount,
		source: input,
		atlas: -10,
	});
	const shading = shadeFace({
		graph,
		geometry: assets.coverage ?? assets.geometry,
		base: makeup.base,
		scar,
		width,
		height,
		opacity: amount,
	});
	const base = assets.pupils
		? pupilLayer({
				graph,
				width,
				height,
				geometry: assets.pupils,
				base: shading,
				eyes: -1,
				pupils: -3,
				art: -12,
				mask: -13,
				opacity: amount,
			})
		: shading;
	const finished = glossLayer({
		graph,
		width,
		height,
		geometry: assets.geometry,
		base,
		settings: assets.settings,
		strength: 1,
	});
	sceneFxaa({ graph, source: finished, width, height, underlay: 0 });
	return { graph, update: makeup.update, select: undefined };
}

export async function openGloss({
	profile,
	width,
	height,
	signal,
	values,
	readFace,
}: Size & {
	profile: GlossProfile;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	readFace: (args: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets, sequence] = await Promise.all([
		lumiBinary(),
		glossAssets({ profile, signal }),
		openTextureSequences({ profile, width, height, signal }),
	]);
	if (!assets || !!sequence !== (profile.layout !== "scar"))
		throw new Error("Missing fitted reflection assets.");
	const { graph, update, select } = glossGraph({
		profile,
		width,
		height,
		assets,
		values,
	});
	const staticArt = [...profile.layers, profile.env];
	const decoded = await Promise.all(
		[...staticArt, ...profile.images].map((image, i) =>
			decodeBoothArt({ image, bytes: assets.images[i], signal })
		)
	);
	const { textures, pixels } = boothPixels({
		images:
			profile.layout === "snow"
				? snowAtlas<{ width: number; height: number }>({
						data: profile.images,
						empty: { width: 1, height: 1 },
					})
				: profile.images,
		pixels:
			profile.layout === "snow"
				? snowAtlas({
						data: decoded.slice(staticArt.length),
						empty: Buffer.alloc(4),
					})
				: decoded.slice(staticArt.length),
	});
	const surfaces = [eyeSurface, crowdSurface, pupilSurface, litSurface];
	const empty = surfaces.map(({ width, height }) =>
		Buffer.alloc(width * height * 4)
	);
	const shade = lightingSurface({ geometry: assets.geometry, width, height });
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			textures: [
				...surfaces,
				...(sequence?.textures ?? []),
				...staticArt.map(({ width, height }) => ({ width, height })),
				...textures,
			],
		},
		pixels: [
			...decoded.slice(0, staticArt.length),
			...pixels,
			...graph.geometry,
		],
		async prepare({ input, seconds, duration }) {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			update({ surface: sample?.maskSurface, styles: sample?.makeupStyles });
			const indices = select?.({ sample, seconds });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const changes = await sequence?.prepare({ seconds, timing, indices });
			const streams = [
				sample?.eyeSurface,
				sample?.maskSurface,
				sample?.pupilSurface,
				shade({ positions: sample?.fitted?.positions }),
			];
			const chunks = streams.flatMap((data, index) => {
				if (data && data.length !== empty[index].length)
					throw new Error("Invalid fitted reflection stream.");
				return [Buffer.of(1), data ?? empty[index]];
			});
			return [timing, ...chunks, ...(changes?.slice(1) ?? [])];
		},
	});
}
