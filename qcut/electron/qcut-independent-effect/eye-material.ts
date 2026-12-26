import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { eyeGlow, irisMask } from "./eye-glow.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { fragment } from "./seek-graph.js";
import type { EffectSession } from "./session.js";
import { decodeLayerPng } from "./rgba-texture.js";
import {
	readEffectAssets,
	decodeEffectImage,
	type EffectAsset,
} from "./texture-asset.js";
import { faceGeometry, eyeSurface, surfacePacket } from "./tint-surface.js";

interface Image extends EffectAsset {
	width: number;
	height: number;
}
export interface EyeProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-eyes";
	layout: "glow";
	requiresMatte: false;
	script: EffectAsset;
	mesh: EffectAsset;
	images: readonly Image[];
	shaders: readonly EffectAsset[];
}
export async function eyeAssets({
	profile,
	signal,
}: {
	profile: EyeProfile;
	signal?: AbortSignal;
}) {
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			profile.mesh,
			profile.script,
			...profile.shaders,
			...profile.images,
		],
	});
	if (!files) return;
	const [mesh, , ...rest] = files;
	const geometry = faceGeometry({ bytes: mesh, eyes: true });
	return {
		geometry,
		shaders: rest.slice(0, profile.shaders.length),
		images: rest.slice(profile.shaders.length),
	};
}

interface EyeScene {
	profile: EyeProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}
export function buildEyeMaterial({
	profile,
	width,
	height,
	values,
	geometry,
	shaders,
	graph,
}: EyeScene & {
	graph: LayerGraph;
	geometry: ReturnType<typeof faceGeometry>;
	shaders: Buffer[];
}) {
	const intensity = values[0] ?? profile.defaultValue;
	const range = values[1] ?? profile.secondaryDefault;
	const color = values[2] ?? profile.extraControls?.[0]?.defaultValue;
	if (
		intensity === undefined ||
		range === undefined ||
		color === undefined ||
		shaders.length !== 3 ||
		profile.images.length !== 2
	)
		throw new Error("Incomplete eye material.");
	const target = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const mask = irisMask({
		graph,
		geometry,
		source: shaders[0],
		texture: -2,
		canvas: { width, height },
		target,
	});
	const { inner, outer } = eyeGlow({
		graph,
		shader: shaders[2],
		target,
		mask,
		range,
	});
	return graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: {
			u_SrcTex: 0,
			u_EyeInputTex: mask,
			u_Albedo: inner,
			u_EyePart: outer,
			u_ColTex: -3,
		},
		uniforms: {
			u_Strength: [1, 2, 0.7],
			u_AllStrength: intensity * 1.5,
			u_Offset: color,
		},
	});
}

export async function openEyeMaterial({
	profile,
	width,
	height,
	values,
	signal,
	readFace,
	faceAbsent,
}: EyeScene & {
	signal: AbortSignal;
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
	faceAbsent?: () => boolean;
}): Promise<EffectSession> {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		eyeAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing or invalid eye material.");
	const graph = layerGraph({ width, height });
	buildEyeMaterial({ profile, width, height, values, graph, ...assets });
	const textures = profile.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		assets.images.map((bytes, i) => {
			const { width, height } = textures[i];
			if (bytes[25] === 6)
				return decodeLayerPng({ png: bytes, width, height, signal });
			return decodeEffectImage({ bytes, pixels: width * height, signal });
		})
	);
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [eyeSurface, ...textures],
		},
		pixels: [...pixels, ...graph.geometry],
		bypass: faceAbsent,
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const vertices = sample
				? surfacePacket({ sample, eyes: true })
				: Buffer.alloc(eyeSurface.width * 4);
			return [
				graph.timing({ seconds, duration, time: seconds }),
				Buffer.from([1]),
				vertices,
			];
		},
	});
}
