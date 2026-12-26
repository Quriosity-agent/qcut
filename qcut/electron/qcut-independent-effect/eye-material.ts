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
	width: number;
	height: number;
}
export interface EyeProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-eyes";
	layout: "glow" | "hearts" | "flash";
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
		],
	});
	if (!files) return;
	const rest = files.slice(profile.mesh ? 2 : 1);
	const geometry = profile.mesh
		? faceGeometry({ bytes: files[0], eyes: true })
		: undefined;
	return {
		geometry,
		shaders: rest.slice(0, profile.shaders.length),
		images: rest.slice(profile.shaders.length),
	};
}

function eyeControls({
	profile,
	values,
}: Pick<EyeScene, "profile" | "values">) {
	const controls = [
		profile.defaultValue,
		profile.secondaryDefault,
		...(profile.extraControls ?? []).map((entry) => entry.defaultValue),
	];
	return controls.map((v, i) => {
		const value = values[i] ?? v;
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
	const graph = layerGraph({ width, height });
	const hearts =
		profile.layout === "hearts"
			? heartMaterial({
					graph,
					width,
					height,
					shaders: assets.shaders,
					controls: eyeControls({ profile, values }),
				})
			: undefined;
	const flash =
		profile.layout === "flash"
			? flashMaterial({
					graph,
					width,
					height,
					shaders: assets.shaders,
					geometry: assets.geometry,
					controls: eyeControls({ profile, values }),
				})
			: undefined;
	if (flash) {
		if (streams?.textures.length !== 4 || profile.images.length !== 3)
			throw new Error("Expected paired flash animations.");
	} else if (hearts) {
		if (streams?.textures.length !== 1 || profile.images.length !== 3)
			throw new Error("Expected a heart animation and palette.");
	} else buildEyeMaterial({ profile, width, height, values, graph, ...assets });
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
			textures: [
				...(hearts ? [] : [eyeSurface]),
				...textures,
				...(streams?.textures ?? []),
			],
		},
		pixels: [...pixels, ...graph.geometry],
		bypass: hearts || flash ? undefined : faceAbsent,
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
			const indices = flash?.update({ sample, seconds });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const packets = [timing, Buffer.from([1]), vertices];
			if (!streams || !indices) return packets;
			const [, ...images] = await streams.prepare({ seconds, timing, indices });
			return [...packets, ...images];
		},
	});
}
