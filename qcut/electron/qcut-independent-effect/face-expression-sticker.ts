import { makeupMaterial } from "./makeup-material.js";
import { contourPass, contourTexture } from "./panel-contour.js";
import { fragment } from "./seek-graph.js";
import { faceLut } from "./face-gloss.js";
import { liquifyAssets, type LiquifyProfile } from "./liquify-assets.js";
import { liquifyPass, liquifySurface } from "./liquify-pass.js";
import { type LookProfile } from "./face-look-profile.js";
import {
	boothPixels,
	decodeBoothArt,
	makeupAtlasLayer,
} from "./face-booth-paint.js";
import { faceGeometry, crowdSurface, eyeSurface } from "./tint-surface.js";
import { fitSurface } from "./fitting-stream.js";
import { headSize } from "./effect-head.js";
import { pupilLayer, pupilSurface, pupilGeometry } from "./face-pupil.js";
import { blendShapeGeometry, deformFittedFace } from "./face-blend-shape.js";
import { styleTexture, type StickerFace } from "./expression-sticker-stream.js";
import {
	portraitFusion,
	stickerRig,
	expressionPlanes,
	pearlMotion,
	pearlWaves,
	pearlTrack,
	animatedContacts,
	expressionHead,
} from "./face-expression-motion.js";
import { scenePlanes } from "./scene-sticker.js";
import { sceneFxaa } from "./scene-fxaa.js";
import { layerGraph } from "./layer-composition.js";
import { readEffectAssets } from "./texture-asset.js";
import { openTextureSequences } from "./seek-stream.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

export interface ExpressionStickerProfile
	extends Omit<LiquifyProfile, "kind" | "overlay" | "stretch">,
		Pick<LookProfile, "images" | "files"> {
	kind: "face-expression-sticker";
	layout: "cute" | "pearls";
}

interface Size {
	width: number;
	height: number;
}
interface Frame {
	input: Uint8Array;
	seconds: number;
}

export function expressionAtlas<T>({
	data,
	empty,
}: {
	data: readonly T[];
	empty: T;
}) {
	if (data.length < 10) throw new RangeError("Incomplete expression makeup.");
	return [...data.slice(0, 8), empty, ...data.slice(8)];
}

export async function expressionStickerAssets({
	profile,
	signal,
}: {
	profile: ExpressionStickerProfile;
	signal?: AbortSignal;
}) {
	const cute = profile.layout === "cute";
	if (
		profile.streams.length !== 2 ||
		profile.images.length !== (cute ? 10 : 12) ||
		profile.files.length !== 9
	)
		return;
	const [files, liquid] = await Promise.all([
		readEffectAssets({
			profile,
			assets: [...profile.files, ...profile.images],
			signal,
		}),
		liquifyAssets({ profile: { ...profile, kind: "face-liquify" }, signal }),
	]);
	if (!files || !liquid || !!liquid.secondary === cute) return;
	return {
		liquid,
		rig: stickerRig({ bytes: files[3], cute }),
		smoothing: cute ? files[8] : undefined,
		eye: faceGeometry({ bytes: files[0], eyes: true }),
		mask: faceGeometry({ bytes: files[1], crowd: true }),
		shape: cute
			? blendShapeGeometry({ mesh: files[4], shape: files[5] })
			: undefined,
		pupils: cute
			? undefined
			: pupilGeometry({ pupil: files[4], cutoff: files[5] }),
		images: files.slice(profile.files.length),
	};
}

type Assets = NonNullable<Awaited<ReturnType<typeof expressionStickerAssets>>>;

function stickerGraph({
	width,
	height,
	assets,
	profile,
}: Size & { assets: Assets; profile: ExpressionStickerProfile }) {
	const graph = layerGraph({ width, height });
	const canvas = { graph, width, height };
	const cute = profile.layout === "cute";
	const palette = -10;
	const fusion = cute
		? undefined
		: portraitFusion({ graph, source: -6, mask: -15 });
	const smooth = assets.smoothing
		? graph.stage({
				source: fragment({ bytes: assets.smoothing })
					.replace(/\bsmooth\b/g, "smoothingFactor")
					.replace("uniform int useMask;", "const int useMask=0;"),
				inputs: { srcImageTex: 0, inputMaskTexture: 0 },
				uniforms: { defaultMaskValue: 1, blurAlpha: 0.6 },
			})
		: 0;
	const grade = graph.stage({
		source: faceLut,
		inputs: { base: fusion?.output ?? smooth, palette },
		uniforms: { strength: cute ? 1 : 0.5 },
	});
	const material = makeupMaterial({ layout: profile.layout });
	const makeup = makeupAtlasLayer({
		material,
		...canvas,
		source: grade,
		opacity: 1,
		eye: assets.eye,
		mask: assets.mask,
		images: expressionAtlas<Size>({
			data: profile.images,
			empty: { width: 1, height: 1 },
		}),
		atlas: palette - 1,
	});
	const contacts = assets.pupils
		? pupilLayer({
				...canvas,
				base: makeup.base,
				geometry: assets.pupils,
				eyes: -1,
				pupils: -3,
				art: palette - 2,
				mask: palette - 3,
				reflect: palette - 4,
				weights: material.iris,
			})
		: animatedContacts({ ...canvas, base: makeup.base, eye: assets.eye });
	const { indices, triples, actions, secondary } = assets.liquid;
	const shared = { ...canvas, indices, triples, slots: 1 as const };
	const contourOrder = assets.liquid.contour;
	if (!contourOrder) throw new Error("Missing expression contour.");
	const applyContour = ({ source }: { source: number }) =>
		contourPass({
			...canvas,
			count: 1,
			source,
			surface: -7,
			indices: contourOrder,
		});
	const before = cute ? applyContour({ source: contacts }) : undefined;
	const first = liquifyPass({
		...shared,
		actions,
		source: before?.output ?? sceneFxaa({ ...canvas, source: contacts }),
		surface: -4,
	});
	const contour = before ?? applyContour({ source: first.output });
	const second = secondary
		? liquifyPass({
				...shared,
				actions: secondary,
				source: contour.output,
				surface: -5,
			})
		: undefined;
	const empty = Array<number>(12).fill(0);
	let basis: readonly number[] = empty;
	const moved = assets.shape
		? deformFittedFace({
				graph,
				geometry: assets.shape,
				base: first.output,
				surface: -5,
				sample: () => basis,
			})
		: first.output;
	const head = cute
		? expressionHead({ ...canvas, base: moved, initial: assets.rig.initial })
		: undefined;
	const motion = pearlMotion({ width, height });
	let state = [0, 0.5, 0.5, 1];
	const clock = () => state;
	const source =
		head?.output ??
		pearlWaves({ ...canvas, base: second?.output ?? moved, clock });
	const layers = cute ? 1 : 2;
	const sprites = scenePlanes({
		graph,
		count: layers,
		images: layers,
		start: 7,
		original: source,
	});
	if (!cute) pearlTrack({ ...canvas, base: sprites.output, clock });
	const warp = { ...liquifySurface, height: 2 };
	const surfaces = [
		eyeSurface,
		crowdSurface,
		pupilSurface,
		warp,
		...(head
			? [fitSurface, { width: headSize, height: headSize, stream: true }]
			: [warp, styleTexture]),
		{ ...contourTexture, height: 1 },
	];
	const blanks = surfaces.map(({ width, height }) =>
		Buffer.alloc(width * height * 4)
	);
	function update({
		sample,
		seconds,
	}: {
		sample: StickerFace | null;
		seconds: number;
	}) {
		fusion?.update({ affine: sample?.style?.affine });
		const face = sample?.landmarks
			? { ...sample, points: sample.landmarks }
			: null;
		makeup.update({
			surface: sample?.maskSurface,
			styles: sample?.makeupStyles,
		});
		basis = sample?.fitted?.basis ?? empty;
		state = motion({ sample, seconds, eyeBlink: sample?.eyeBlink });
		sprites.update({
			planes: expressionPlanes({
				sample,
				width,
				height,
				planes: assets.rig.planes,
			}),
		});
		const chunks = [
			sample?.eyeSurface,
			sample?.maskSurface,
			sample?.pupilSurface,
			first.encode({ sample: face }),
			...(head
				? [sample?.fitted?.positions, head.encode({ sample, seconds })]
				: [second?.encode({ sample: face }), sample?.style?.rgba]),
			contour.encode({ sample: face }),
		];
		return chunks.flatMap((bytes, i) => {
			if (bytes && bytes.length !== blanks[i].length)
				throw new RangeError("Invalid expression sticker surface.");
			return [Buffer.of(1), bytes ?? blanks[i]];
		});
	}
	return { graph, surfaces, update };
}

export async function openExpressionSticker({
	profile,
	width,
	height,
	signal,
	readFace,
}: Size & {
	profile: ExpressionStickerProfile;
	signal: AbortSignal;
	readFace: (frame: Frame) => Promise<StickerFace | null>;
}) {
	const [file, assets, sequence] = await Promise.all([
		lumiBinary(),
		expressionStickerAssets({ profile, signal }),
		openTextureSequences({ profile, width, height, signal }),
	]);
	if (!assets || !sequence)
		throw new Error("Missing expression sticker assets.");
	const { graph, surfaces, update } = stickerGraph({
		width,
		height,
		assets,
		profile,
	});
	const decoded = await Promise.all(
		profile.images.map((image, i) =>
			decodeBoothArt({ image, bytes: assets.images[i], signal })
		)
	);
	const lip = profile.layout === "cute" ? 0.35 : 0;
	for (const tile of [decoded[6], decoded[7]]) {
		for (let j = 0; j < tile.length; j++) tile[j] = Math.round(tile[j] * lip);
	}
	const { textures, pixels } = boothPixels({
		images: expressionAtlas<Size>({
			data: profile.images,
			empty: { width: 1, height: 1 },
		}),
		pixels: expressionAtlas({ data: decoded, empty: Buffer.alloc(4) }),
	});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			clockSlots: graph.clockSlots,
			extendedClock: true,
			textures: [...surfaces, ...sequence.textures, ...textures],
		},
		pixels: [...pixels, ...graph.geometry],
		async prepare({ input, seconds, duration }) {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const chunks = update({ sample, seconds });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const frames = await sequence.prepare({ seconds, timing });
			return [timing, ...chunks, ...frames.slice(1)];
		},
	});
}
