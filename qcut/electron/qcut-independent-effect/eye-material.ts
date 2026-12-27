import { electricMaterial } from "./eye-electric.js";
import { laserMaterial } from "./eye-laser.js";
import { flashMaterial } from "./eye-flash.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { heartMaterial } from "./eye-planes.js";
import { openTextureSequences } from "./seek-stream.js";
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
	straightAlpha?: boolean;
	width: number;
	height: number;
}
export interface EyeProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-eyes";
	layout: "glow" | "hearts" | "flash" | "laser" | "electric";
	surfaces?: readonly EffectAsset[];
	dependencies?: readonly EffectAsset[];
	sceneDefaults?: readonly number[];
	laserStyle?: "hearts" | "streak";
	requiresMatte: false;
	script: EffectAsset;
	mesh?: EffectAsset;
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
			...(profile.mesh ? [profile.mesh] : []),
			profile.script,
			...profile.shaders,
			...profile.images,
			...(profile.surfaces ?? []),
			...(profile.dependencies ?? []),
		],
	});
	if (!files) return;
	const rest = files.slice(profile.mesh ? 2 : 1);
	const imageEnd = profile.shaders.length + profile.images.length;
	const geometry = profile.mesh
		? faceGeometry({ bytes: files[0], eyes: true })
		: undefined;
	return {
		geometry,
		shaders: rest.slice(0, profile.shaders.length),
		images: rest.slice(profile.shaders.length, imageEnd),
		surfaces: rest.slice(imageEnd, imageEnd + (profile.surfaces?.length ?? 0)),
	};
}

export function eyeControls({
	profile,
	values,
}: Pick<EyeScene, "profile" | "values">) {
	const controls = [
		profile.defaultValue,
		profile.secondaryDefault,
		...(profile.extraControls ?? []).map((entry) => entry.defaultValue),
	];
	return controls.map((v, i) => {
		// Unset adjustments keep the scene values, which can differ from the catalog sliders.
		const value = values[i] ?? profile.sceneDefaults?.[i] ?? v;
		if (
			value === undefined ||
			!Number.isFinite(value) ||
			value < 0 ||
			value > 1
		)
			throw new Error("Invalid eye control.");
		return value;
	});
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
	geometry?: ReturnType<typeof faceGeometry>;
	shaders: Buffer[];
}) {
	const [intensity, range, color] = eyeControls({ profile, values });
	if (
		!geometry ||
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

const eyeTextures = {
	glow: { images: 2, streams: 0, surfaces: 0 },
	hearts: { images: 3, streams: 1, surfaces: 0 },
	flash: { images: 3, streams: 4, surfaces: 0 },
	laser: { images: 4, streams: 0, surfaces: 1 },
	electric: { images: 3, streams: 3, surfaces: 3 },
} as const;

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
	const [file, assets, streams] = await Promise.all([
		lumiBinary(),
		eyeAssets({ profile, signal }),
		profile.streams.length
			? openTextureSequences({ profile, width, height, signal })
			: undefined,
	]);
	if (!assets) throw new Error("Missing or invalid eye material.");
	const expected = eyeTextures[profile.layout];
	if (
		(streams?.textures.length ?? 0) !== expected.streams ||
		profile.images.length !== expected.images ||
		assets.surfaces.length !== expected.surfaces
	)
		throw new Error("Unexpected eye material textures.");
	const graph = layerGraph({ width, height });
	const drawing = {
		graph,
		width,
		height,
		...assets,
		controls: eyeControls({ profile, values }),
	};
	const hearts =
		profile.layout === "hearts" ? heartMaterial(drawing) : undefined;
	const flash = profile.layout === "flash" ? flashMaterial(drawing) : undefined;
	const laser =
		profile.layout === "laser"
			? laserMaterial({
					...drawing,
					style: profile.laserStyle,
					cylinder: assets.surfaces[0],
				})
			: undefined;
	const electric =
		profile.layout === "electric" ? electricMaterial(drawing) : undefined;
	if (profile.layout === "glow")
		buildEyeMaterial({ profile, width, height, values, graph, ...assets });
	const textures = profile.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		assets.images.map((bytes, i) => {
			const { width, height } = textures[i];
			if (bytes[25] === 6)
				return decodeLayerPng({
					png: bytes,
					width,
					height,
					signal,
					premultiply: !profile.images[i].straightAlpha,
				});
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
			textures: [
				...(hearts ? [] : [eyeSurface]),
				...textures,
				...(streams?.textures ?? []),
			],
		},
		pixels: [...pixels, ...graph.geometry],
		bypass: profile.layout === "glow" ? faceAbsent : undefined,
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			if (hearts && streams) {
				const index = hearts.update({ sample, seconds });
				return streams.prepare({
					timing: graph.timing({ seconds, duration, time: seconds }),
					seconds,
					indices: [index],
				});
			}
			const vertices = sample
				? surfacePacket({ sample, eyes: true })
				: Buffer.alloc(eyeSurface.width * 4);
			laser?.update({ sample, seconds });
			electric?.update({ sample });
			const indices = flash?.update({ sample, seconds });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const packets = [timing, Buffer.from([1]), vertices];
			if (!streams) return packets;
			const [, ...images] = await streams.prepare({ seconds, timing, indices });
			return [...packets, ...images];
		},
	});
}
