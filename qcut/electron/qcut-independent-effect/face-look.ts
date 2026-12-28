import { makeupMaterial } from "./makeup-material.js";
import { kiraSurface, openKiraPoints } from "./face-kira-points.js";
import { angelHalo, angelLook, gothicLook } from "./face-look-glitter.js";
import { packedMatte } from "./face-sprite-stream.js";
import { smokePlacement } from "./face-look-lenses.js";
import { fitGeometry } from "./face-fit.js";
import { fitSurface } from "./fitting-stream.js";
import { pupilLayer, pupilSurface, pupilGeometry } from "./face-pupil.js";
import { eyeSurface, crowdSurface, faceGeometry } from "./tint-surface.js";
import {
	boothPixels,
	decodeBoothArt,
	makeupAtlasLayer,
} from "./face-booth-paint.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { readEffectAssets } from "./texture-asset.js";
import { openTextureSequences } from "./seek-stream.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { faceLut } from "./face-gloss.js";
import { heartIris, vampireLook } from "./face-look-lenses.js";
import {
	type LookProfile,
	lookCoordinates,
	lookAtlas,
} from "./face-look-profile.js";

const layoutSizes = {
	heart: [5, 12, 1],
	vampire: [9, 11, 2],
	gothic: [11, 14, 0],
	angel: [14, 15, 0],
};
export async function lookAssets({
	profile,
	signal,
}: {
	profile: LookProfile;
	signal?: AbortSignal;
}) {
	const { layout, images, streams } = profile;
	if (profile.requiresMatte !== (layout === "vampire")) return;
	const [fileCount, imageCount, streamCount] = layoutSizes[layout];
	if (
		fileCount !== profile.files.length ||
		imageCount !== images.length ||
		streamCount !== streams.length
	)
		return;
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [...profile.files, ...images],
	});
	if (!files) return;
	return {
		eyes: faceGeometry({ bytes: files[0], eyes: true }),
		mask: faceGeometry({ bytes: files[1], crowd: true }),
		sparkleMask:
			layout === "gothic" || layout === "angel"
				? faceGeometry({ bytes: files[fileCount - 1], crowd: true })
				: undefined,
		pupils:
			layout === "heart"
				? undefined
				: pupilGeometry({ pupil: files[3], cutoff: files[4] }),
		fit:
			layout === "vampire" || layout === "gothic"
				? fitGeometry({ bytes: files[5] })
				: undefined,
		files: files.slice(0, fileCount),
		images: files.slice(fileCount),
	};
}

export interface LookDraw {
	camera: () => FacePropSample["camera"];
	active: () => number;
	smoke: () => number[];
	graph: LayerGraph;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	profile: LookProfile;
	assets: NonNullable<Awaited<ReturnType<typeof lookAssets>>>;
}

export function lookGraph(draw: LookDraw) {
	const { graph, width, height, values, assets, profile } = draw;
	const { layout } = profile;
	const heart = layout === "heart";
	const vampire = layout === "vampire";
	const angel = layout === "angel";
	const gothic = layout === "gothic";
	const opacity = angel
		? (values[4] ?? 0.9)
		: heart
			? (values[1] ?? 0.5)
			: vampire
				? 0.8
				: 1;
	const palette = vampire ? -8 : gothic ? -5 : -6;
	const base = angel
		? angelHalo(draw)
		: gothic
			? 0
			: graph.stage({
					source: faceLut,
					inputs: { base: 0, palette },
					uniforms: { strength: values[2] ?? (heart ? 0.5 : 1) },
				});
	const material = gothic ? makeupMaterial({ layout }) : undefined;
	const coordinates = lookCoordinates({ layout });
	const makeup = makeupAtlasLayer({
		layout: coordinates.paint,
		material,
		graph,
		width,
		height,
		images: lookAtlas<{ width: number; height: number }>({
			data: profile.images,
			empty: { width: 1, height: 1 },
		}),
		eye: assets.eyes,
		mask: assets.mask,
		opacity,
		source: base,
		atlas: palette - 1,
	});
	const face = assets.pupils
		? pupilLayer({
				graph,
				width,
				height,
				geometry: assets.pupils,
				weights: material?.iris,
				stencil: coordinates.stencil,
				base: makeup.base,
				eyes: -1,
				pupils: -3,
				art: palette - 2,
				mask: palette - 3,
				...(angel ? { reflect: -10, reflectOpacity: opacity } : {}),
				color: vampire ? (values[0] ?? 0) : 0,
				opacity,
			})
		: makeup.base;
	if (heart) {
		const source = heartIris({ ...draw, base: face });
		sceneFxaa({ graph, source, width, height, underlay: 0 });
	} else if (gothic) {
		gothicLook({ ...draw, base: face });
	} else {
		const base = sceneFxaa({ graph, source: face, width, height });
		if (angel) angelLook({ ...draw, base });
		else
			graph.blend({
				background: 0,
				foreground: vampireLook({ ...draw, base }),
			});
	}
	return makeup.update;
}

export async function openLook({
	profile,
	width,
	height,
	matteWidth,
	matteHeight,
	signal,
	values,
	readFace,
}: {
	profile: LookProfile;
	width: number;
	height: number;
	matteWidth: number;
	matteHeight: number;
	signal: AbortSignal;
	values: readonly (number | undefined)[];
	readFace: (args: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets, sequence] = await Promise.all([
		lumiBinary(),
		lookAssets({ profile, signal }),
		openTextureSequences({ profile, width, height, signal }),
	]);
	if (!assets || !!sequence !== !!profile.streams.length)
		throw new Error("Missing face look assets.");
	const graph = layerGraph({ width, height });
	const findStars =
		profile.layout === "angel"
			? openKiraPoints({ width, height, pattern: "angel" })
			: undefined;
	let count = 0;
	let position = [0, 0, 0, 0];
	let camera: FacePropSample["camera"];
	const update = lookGraph({
		profile,
		width,
		height,
		assets,
		values,
		graph,
		smoke: () => position,
		camera: () => camera,
		active: () => count,
	});
	const decoded = await Promise.all(
		profile.images.map((image, i) =>
			decodeBoothArt({ image, bytes: assets.images[i], signal })
		)
	);
	const { textures, pixels } = boothPixels({
		images: lookAtlas<{ width: number; height: number }>({
			data: profile.images,
			empty: { width: 1, height: 1 },
		}),
		pixels: lookAtlas({ data: decoded, empty: Buffer.alloc(4) }),
	});
	const surfaces = [
		eyeSurface,
		crowdSurface,
		pupilSurface,
		fitSurface,
		...(findStars ? [kiraSurface] : []),
		...(profile.requiresMatte
			? [{ width: matteWidth, height: matteHeight, stream: true }]
			: []),
	];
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
			textures: [...surfaces, ...(sequence?.textures ?? []), ...textures],
		},
		pixels: [...pixels, ...graph.geometry],
		async prepare({ input, seconds, duration }) {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			camera = sample?.camera;
			update({ surface: sample?.maskSurface, styles: sample?.makeupStyles });
			if (profile.requiresMatte)
				position = smokePlacement({ sample, width, height });
			const spots = findStars?.({ input });
			count = spots?.count ?? 0;
			const timing = graph.timing({ seconds, duration, time: seconds });
			const frames = await sequence?.prepare({ seconds, timing });
			const streams = [
				sample?.eyeSurface,
				sample?.maskSurface,
				sample?.pupilSurface,
				sample?.fitted?.positions,
				...(spots ? [spots.bytes] : []),
				...(profile.requiresMatte
					? [packedMatte({ sample, length: matteWidth * matteHeight })]
					: []),
			];
			const chunks = streams.flatMap((data, i) => {
				if (data && data.length !== empty[i].length)
					throw new Error("Wrong face look surface size.");
				return [Buffer.of(1), data ?? empty[i]];
			});
			return [timing, ...chunks, ...(frames?.slice(1) ?? [])];
		},
	});
}
