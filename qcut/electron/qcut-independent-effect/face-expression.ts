import { blendShapeGeometry, deformFittedFace } from "./face-blend-shape.js";
import { fitSurface } from "./fitting-stream.js";
import { pupilGeometry, pupilLayer, pupilSurface } from "./face-pupil.js";
import { eyeSurface } from "./tint-surface.js";
import type { SeekFaceProfile } from "./seek-face.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { readEffectAssets, type EffectAsset } from "./texture-asset.js";
import { decodeLayerPng } from "./rgba-texture.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";

interface Image extends EffectAsset {
	width: number;
	height: number;
}

export interface ExpressionProfile
	extends Omit<SeekFaceProfile, "kind" | "rig" | "requiresMatte"> {
	kind: "face-expression";
	layout: "hearts";
	requiresMatte: false;
	mesh: EffectAsset;
	shape: EffectAsset;
	controller: EffectAsset;
	pupil: EffectAsset;
	cutoff: EffectAsset;
	images: readonly [Image, Image];
}

export async function expressionAssets({
	profile,
	signal,
}: {
	profile: ExpressionProfile;
	signal?: AbortSignal;
}) {
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			profile.mesh,
			profile.shape,
			profile.pupil,
			profile.cutoff,
			profile.controller,
			...profile.images,
		],
	});
	if (!files) return;
	const [mesh, shape, pupil, cutoff] = files;
	return {
		face: blendShapeGeometry({ mesh, shape }),
		eyes: pupilGeometry({ pupil, cutoff }),
		images: files.slice(5),
	};
}

type Assets = NonNullable<Awaited<ReturnType<typeof expressionAssets>>>;
interface Size {
	width: number;
	height: number;
}

export function heartExpressionGraph({
	width,
	height,
	assets,
	basis,
}: Size & {
	assets: Pick<Assets, "face" | "eyes">;
	basis: () => readonly number[];
}) {
	const graph = layerGraph({ width, height });
	const art = graph.stage({
		width: 256,
		height: 256,
		inputs: { heart: -4 },
		uniforms: {},
		source: layerShader({
			body: `uniform sampler2D heart;
  void main(){
   vec2 uv=(vUv-.5)/.7+.5;
   pixel=texture(heart,uv);
  }`,
		}),
	});
	const painted = pupilLayer({
		graph,
		geometry: assets.eyes,
		width,
		height,
		base: 0,
		eyes: -3,
		pupils: -2,
		art,
		mask: -5,
	});
	deformFittedFace({
		graph,
		geometry: assets.face,
		base: painted,
		surface: -1,
		sample: basis,
		intermediate: { width: 720, height: 1280 },
	});
	return graph;
}

export async function openExpression({
	profile,
	width,
	height,
	signal,
	readFace,
}: Size & {
	profile: ExpressionProfile;
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		expressionAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing expression material.");
	const emptyBasis = Array<number>(12).fill(0);
	let basis: readonly number[] = emptyBasis;
	const graph = heartExpressionGraph({
		width,
		height,
		assets,
		basis: () => basis,
	});
	const textures = profile.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		assets.images.map((png, i) =>
			decodeLayerPng({ png, ...textures[i], signal })
		)
	);
	const dynamic = [fitSurface, pupilSurface, eyeSurface];
	const blank = dynamic.map(({ width, height }) =>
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
			textures: [...dynamic, ...textures],
		},
		pixels: [...pixels, ...graph.geometry],
		prepare: async ({ input, seconds, duration }) => {
			const face = await readFace({ input, seconds });
			signal.throwIfAborted();
			const values = [
				face?.fitted?.positions,
				face?.pupilSurface,
				face?.eyeSurface,
			];
			if (
				face &&
				(face.fitted?.basis?.length !== 12 ||
					values.some((b, i) => b?.length !== blank[i].length))
			)
				throw new Error("Missing tracked expression surface.");
			basis = face?.fitted?.basis ?? emptyBasis;
			return [
				graph.timing({ seconds, duration, time: seconds }),
				...values.flatMap((data, i) => [Buffer.from([1]), data ?? blank[i]]),
			];
		},
	});
}
