import type { SeekFaceProfile } from "./seek-face.js";
import { readEffectAssets, type EffectAsset } from "./texture-asset.js";
import {
	boothPixels,
	decodeBoothArt,
	makeupAtlasLayer,
} from "./face-booth-paint.js";
import { eyeSurface, crowdSurface, faceGeometry } from "./tint-surface.js";
import { fitSurface } from "./fitting-stream.js";
import { layerGraph } from "./layer-composition.js";
import { faceLut } from "./face-gloss.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { type FacePropSample } from "./face-prop-transform.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { openTextureSequences } from "./seek-stream.js";
import { festiveSparkles } from "./face-festive-fit.js";
import { openHolidayTree } from "./face-festive-tree.js";
import { winterHat } from "./face-festive-hat.js";
import { pupilGeometry, pupilLayer, pupilSurface } from "./face-pupil.js";
import { lightingSurface, litSurface } from "./face-gloss-material.js";
import { winterPaint } from "./face-festive-paint.js";
import { newYearProps } from "./face-festive-ears.js";

interface Image extends EffectAsset {
	width: number;
	height: number;
}
export interface FestiveProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-festive";
	layout: "new-year" | "winter-hat" | "tree";
	projection: "sprite" | "vertical";
	overlayProjection?: "sprite" | "base";
	requiresMatte: false;
	files: readonly EffectAsset[];
	images: readonly Image[];
	meshes: readonly EffectAsset[];
	materials: readonly EffectAsset[];
	nodes: readonly number[];
	anchor: number;
}
export async function festiveAssets({
	profile,
	signal,
}: {
	profile: FestiveProfile;
	signal?: AbortSignal;
}) {
	const { files, images, meshes, materials } = profile;
	const hat = profile.layout === "winter-hat";
	if (profile.layout === "tree") {
		if (
			files.length !== 16 ||
			meshes.length !== 18 ||
			materials.length !== 6 ||
			images.length !== 31 ||
			profile.nodes.length !== meshes.length ||
			profile.streams.length !== 0
		)
			return;
	} else if (
		files.length !== (hat ? 16 : 9) ||
		images.length !== (hat ? 33 : 18) ||
		meshes.length !== (hat ? 28 : 8) ||
		materials.length !== (hat ? 13 : 6) ||
		profile.nodes.length !== meshes.length ||
		profile.streams.length !== (hat ? 0 : 1)
	)
		return;
	const blobs = await readEffectAssets({
		profile,
		assets: [...files, ...meshes, ...materials, ...images],
		signal,
	});
	if (!blobs) return;
	const a = files.length,
		b = a + meshes.length,
		c = b + materials.length;
	return {
		eyes: faceGeometry({ bytes: blobs[0], eyes: true }),
		mask: faceGeometry({ bytes: blobs[1], crowd: true }),
		files: blobs.slice(0, a),
		meshes: blobs.slice(a, b),
		materials: blobs.slice(b, c),
		images: blobs.slice(c),
	};
}
export type FestiveAssets = NonNullable<
	Awaited<ReturnType<typeof festiveAssets>>
>;
function atlas<T>({ values, empty }: { values: readonly T[]; empty: T }) {
	return [...values.slice(0, 8), empty, ...values.slice(8)];
}

export interface FestiveOptions {
	profile: FestiveProfile;
	width: number;
	height: number;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	readFace: (args: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}

export async function openFestive({
	profile,
	width,
	height,
	signal,
	values,
	readFace,
}: FestiveOptions) {
	const [file, assets, frames] = await Promise.all([
		lumiBinary(),
		festiveAssets({ profile, signal }),
		openTextureSequences({ profile, width, height, signal }),
	]);
	const hat = profile.layout === "winter-hat";
	if (profile.layout === "tree" && assets)
		return openHolidayTree({
			profile,
			width,
			height,
			signal,
			readFace,
			file,
			assets,
		});
	if (!assets || !!frames === hat)
		throw new Error("Missing festive prop material.");
	const graph = layerGraph({ width, height });
	const [
		first = hat ? 0.8 : 0.5,
		opacity = 0.5,
		third = hat ? 0.8 : 0.5,
		color = 0,
	] = values;
	const graded = hat
		? 0
		: graph.stage({
				source: faceLut,
				inputs: { base: 0, palette: -5 },
				uniforms: { strength: first },
			});
	const makeup = makeupAtlasLayer({
		layout: hat ? "classic" : "compact",
		graph,
		width,
		height,
		images: atlas<{ width: number; height: number }>({
			values: profile.images,
			empty: { width: 1, height: 1 },
		}),
		eye: assets.eyes,
		mask: assets.mask,
		opacity: hat ? opacity : opacity * 0.5,
		source: graded,
		atlas: -6,
	});
	const iris = hat
		? pupilLayer({
				graph,
				width,
				height,
				base: makeup.base,
				eyes: -1,
				pupils: -3,
				art: -7,
				mask: -8,
				reflect: -9,
				geometry: pupilGeometry({
					pupil: assets.files[10],
					cutoff: assets.files[11],
				}),
				opacity,
			})
		: makeup.base;
	const painted = sceneFxaa({
		graph,
		source: iris,
		width,
		height,
		underlay: 0,
	});
	const common = { graph, assets, width, height, profile };
	const shine = hat
		? winterPaint({ ...common, base: painted, opacity })
		: undefined;
	const shade = shine
		? lightingSurface({ width, height, geometry: shine.geometry })
		: undefined;
	const prop = shine
		? winterHat({
				...common,
				base: shine.base,
				texture: first,
				filter: third,
				color,
			})
		: newYearProps({
				...common,
				base: festiveSparkles({
					graph,
					base: painted,
					mesh: assets.files[3],
					shader: assets.files[8],
					amount: third,
				}),
			});
	const decoded = await Promise.all(
		profile.images.map((image, i) =>
			decodeBoothArt({ image, bytes: assets.images[i], signal })
		)
	);
	const atlasImages = atlas<{ width: number; height: number }>({
		values: profile.images.slice(0, 12),
		empty: { width: 1, height: 1 },
	});
	const art = boothPixels({
		images: atlasImages,
		pixels: atlas({ values: decoded.slice(0, 12), empty: Buffer.alloc(4) }),
	});
	const surfaces = hat
		? [eyeSurface, crowdSurface, pupilSurface, litSurface]
		: [eyeSurface, crowdSurface, fitSurface];
	const maps = hat
		? [
				decoded.slice(12, 21),
				decoded.slice(21, 26),
				decoded.slice(26, 30),
				decoded.slice(30),
			]
		: [decoded.slice(12)];
	const sheets = maps.map((parts, i) => {
		const width = i === 3 ? 64 : 512;
		const pixels = Buffer.concat(parts);
		const height = pixels.length / (4 * width);
		if (!Number.isInteger(height) || height > 4096)
			throw new RangeError("Invalid festive atlas dimensions.");
		return { pixels, texture: { width, height } };
	});
	const empty = surfaces.map(({ width, height }) =>
		Buffer.alloc(width * height * 4)
	);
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
				...(frames?.textures ?? []),
				...art.textures,
				...sheets.map(({ texture }) => texture),
				prop.texture,
			],
		},
		pixels: [
			...art.pixels,
			...sheets.map(({ pixels }) => pixels),
			prop.pixels,
			...graph.geometry,
		],
		async prepare({ input, seconds, duration }) {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			makeup.update({ surface: sample?.maskSurface });
			prop.update({ sample });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const updates = await frames?.prepare({ seconds, timing });
			const planes = [
				sample?.eyeSurface,
				sample?.maskSurface,
				...(shade
					? [
							sample?.pupilSurface,
							shade({ positions: sample?.fitted?.positions }),
						]
					: [sample?.fitted?.positions]),
			];
			const chunks = planes.flatMap((data, i) => [
				Buffer.of(1),
				data ?? empty[i],
			]);
			return [timing, ...chunks, ...(updates?.slice(1) ?? [])];
		},
	});
}
