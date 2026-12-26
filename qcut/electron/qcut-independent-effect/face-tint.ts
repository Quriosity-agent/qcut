import {
	faceGeometry,
	faceSurface,
	faceSurfaceVertex,
	surfacePacket,
} from "./tint-surface.js";
import {
	estimateFaceCamera,
	projectFacePlane,
	type Layout,
	type FacePropSample,
} from "./face-prop-transform.js";
import { openTextureSequences } from "./seek-stream.js";
import { scenePlanes } from "./scene-sticker.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import type { SeekFaceProfile } from "./seek-face.js";
import { fragment } from "./seek-graph.js";
import type { EffectSession } from "./session.js";
import { decodeEffectImage, readEffectAsset } from "./texture-asset.js";

interface Asset {
	segments: readonly string[];
	size: number;
	sha256: string;
}
export interface TintProfile
	extends Omit<SeekFaceProfile, "rig" | "kind" | "requiresMatte"> {
	kind: "face-tint";
	layout: "green" | "red";
	requiresMatte: false;
	mesh: Asset;
	mask: Asset;
	shaders: readonly Asset[];
	script: Asset;
}

export async function tintAssets({
	profile,
	signal,
}: {
	profile: TintProfile;
	signal?: AbortSignal;
}) {
	const { effectId, packageHash } = profile;
	const files = await Promise.all(
		[profile.mesh, profile.mask, profile.script, ...profile.shaders].map(
			({ segments, size, sha256 }) =>
				readEffectAsset({
					effectId,
					packageHash,
					segments: [...segments],
					size,
					sha256,
					signal,
				})
		)
	);
	if (!files.every((file) => file !== null)) return;
	const [mesh, mask, , ...shaders] = files;
	return { geometry: faceGeometry({ bytes: mesh }), mask, shaders };
}

interface TintScene {
	profile: TintProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
}

export function buildTint({
	profile,
	width,
	height,
	values,
	graph,
	geometry,
	shaders,
}: TintScene & {
	graph: LayerGraph;
	geometry: ReturnType<typeof faceGeometry>;
	shaders: Buffer[];
}) {
	const red = profile.layout === "red";
	const size = red
		? (values[2] ?? profile.extraControls?.[0]?.defaultValue)
		: (values[0] ?? profile.defaultValue);
	const alpha = values[1] ?? profile.secondaryDefault;
	if (
		size === undefined ||
		alpha === undefined ||
		shaders.length !== (red ? 4 : 3)
	)
		throw new Error("Incomplete tint material.");
	const quarter = {
		width: Math.max(1, Math.floor(width / 4)),
		height: Math.max(1, Math.floor(height / 4)),
	};
	const coverage = graph.stage({
		...quarter,
		geometry,
		vertex: faceSurfaceVertex,
		source: fragment({ bytes: shaders[red ? 0 : 2] }).replace(
			"#define sucaiTexCoord vUv",
			"#define sucaiTexCoord vec2(vUv.x,1.-vUv.y)"
		),
		uniforms: { canvas: [width, height], size: 1.2 - 0.4 * size },
		inputs: { surface: -1, sucaiImageTexture: -2 },
		depthClear: "transparent-replace",
	});
	// The material uses a fixed design resolution even on horizontal clips.
	const radii = { inputWidth: 720, inputHeight: 1280, blurSize: 5 };
	let chin = 0,
		bridge = 0;
	const horizontal = graph.stage({
		...quarter,
		inputs: { inputImageTexture: coverage },
		uniforms: radii,
		source: fragment({
			bytes: shaders[red ? 3 : 1],
			replace: {
				centerY: "qClock.x",
				centerY1: "qClock.y",
				myTime: "qClock.z",
			},
		}),
		clock: ({ seconds }) => [chin, bridge, seconds],
	});
	const output = graph.stage({
		inputs: { inputImageTexture: horizontal, oriImageTexture: 0 },
		uniforms: {
			...radii,
			alpha,
			u_AlbedoColor: red
				? [1, 0.651142478, 0.651142478, 1]
				: [0.450248212, 0.895342827, 0.468415111, 1],
		},
		source: fragment({ bytes: shaders[red ? 1 : 0] }),
	});
	return {
		output,
		update({ sample }: { sample: FacePropSample }) {
			const bytes = surfacePacket({ sample });
			chin = 1 - sample.points[16].y / height;
			bridge = 1 - sample.points[46].y / height;
			return bytes;
		},
	};
}

const cheeks: readonly Layout[] = [
	{ offset: [-4, -0.2, -0.6], scale: [2, 2.5] },
	{ offset: [3.5, 0.1, -0.6], scale: [-2, 2.5] },
];

export function cheekPlanes({
	sample,
	width,
	height,
}: {
	sample: FacePropSample | null;
	width: number;
	height: number;
}) {
	const camera = sample?.camera
		? estimateFaceCamera({
				sample: { ...sample, points: sample.points.slice(0, 106) },
				width,
				height,
			})
		: null;
	if (!camera) return Array<number>(18).fill(0);
	return cheeks.flatMap(
		(placement) =>
			projectFacePlane({
				camera,
				placement,
				width,
				height,
				strip: { width: 280, height: 280 },
			}).rows
	);
}

export async function openTint({
	profile,
	width,
	height,
	values,
	signal,
	readFace,
	faceAbsent,
}: TintScene & {
	signal: AbortSignal;
	faceAbsent?: () => boolean;
	readFace: ({
		input,
		seconds,
	}: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}): Promise<EffectSession> {
	const [file, assets, streams] = await Promise.all([
		lumiBinary(),
		tintAssets({ profile, signal }),
		profile.layout === "red"
			? openTextureSequences({ profile, width, height, signal })
			: undefined,
	]);
	if (!assets) throw new Error("Missing or invalid tint assets.");
	const graph = layerGraph({ width, height });
	const tint = buildTint({ profile, width, height, values, graph, ...assets });
	if (profile.layout === "red" && streams?.textures.length !== 2)
		throw new Error("Missing cheek sequences.");
	const art = streams
		? scenePlanes({
				graph,
				count: 2,
				images: 2,
				start: 2,
				original: tint.output,
				affected: [0, 1],
				opacity: values[0] ?? profile.defaultValue,
			})
		: undefined;
	const mask = await decodeEffectImage({
		bytes: assets.mask,
		pixels: 200 * 200,
		signal,
	});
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
				faceSurface,
				{ width: 200, height: 200 },
				...(streams?.textures ?? []),
			],
		},
		pixels: [mask, ...graph.geometry],
		bypass: faceAbsent,
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const bytes = sample
				? tint.update({ sample })
				: Buffer.alloc(faceSurface.width * 4);
			if (art) art.update({ planes: cheekPlanes({ sample, width, height }) });
			const timing = graph.timing({ seconds, duration, time: seconds });
			const packets = [timing, Buffer.from([1]), bytes];
			if (!streams) return packets;
			const [, ...textures] = await streams.prepare({
				timing,
				seconds: Math.max(seconds - 0.4, 0),
			});
			return [...packets, ...textures];
		},
	});
}
