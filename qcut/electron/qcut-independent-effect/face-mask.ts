import { openHairLightning } from "./face-hair-lightning.js";
import { segmentPaths } from "./segment-stream.js";
import { faceCrossFlash } from "./face-cross-flash.js";
import { butterflyGlitter } from "./face-kira-butterfly.js";
import { neonSignal } from "./face-neon-signal.js";
import { bubbleGlitter } from "./face-kira-bubble.js";
import { fishGlitter } from "./face-kira-fish.js";
import { loveGlitter } from "./face-kira-love.js";
import { goldGlitter } from "./face-kira.js";
import { openKiraPoints, kiraSurface } from "./face-kira-points.js";
import { invisibleGlass } from "./portrait-glass.js";
import { faceSharpFlash } from "./face-sharp-flash.js";
import { faceElasticGraph } from "./face-elastic.js";
import { faceExposureGraph } from "./face-exposure.js";
import { lionLayers } from "./face-lion.js";
import { fanLayers } from "./face-fan.js";
import { premultiplyRgba } from "./layer-alpha.js";
import { alternatingGlow } from "./face-fill-glow.js";
import { sunglasses } from "./face-fill.js";
import { analogTapeGraph } from "./face-analog-tape.js";
import { faceGradientGraph } from "./face-gradient.js";
import { facePanGraph } from "./face-pan-camera.js";
import { vfSamples } from "../native-pipeline/filters/filter-lab-vf.js";
import { packedMatte } from "./face-sprite-stream.js";
import { openTextureSequences } from "./seek-stream.js";
import { blossomMaterial } from "./face-blossom.js";
import { effectControls } from "./profiles.js";
import { seekFaceTime, type SeekFaceProfile } from "./seek-face.js";
import type { FacePropSample } from "./face-prop-transform.js";
import {
	faceGeometry,
	singleFaceIndices,
	crowdSurface,
	faceSurfaceVertex,
	surfacePacket,
} from "./tint-surface.js";
import { faceMaskFragment, fragment } from "./seek-graph.js";
import { pairedShaders } from "./layer-vertex.js";
import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { lumiBinary } from "./lumi-host.js";
import { diamondBokeh } from "./face-diamond.js";
import { openMaskWorker } from "./face-mask-worker.js";
import { hasLayerClips, type ClipPin } from "./layer-video.js";
import {
	readEffectAssets,
	decodeEffectImage,
	type EffectAsset,
} from "./texture-asset.js";

export interface MaskProfile extends Omit<SeekFaceProfile, "kind" | "rig"> {
	kind: "face-mask";
	lumiFill?: true;
	projection?: "base" | "sprite";
	layout:
		| "hair-lightning"
		| "glass"
		| "analog-tape"
		| "zoom-exposure"
		| "sharp-flash"
		| "gradient-blur"
		| "elastic-flash"
		| "pan-camera"
		| "diamond-bokeh"
		| "neon-signal"
		| "bubble-grid"
		| "kira-fish"
		| "kira-love"
		| "cross-flash"
		| "kira-butterfly"
		| "kira-gold"
		| "glitter"
		| "blossom"
		| "shades"
		| "alternating"
		| "fan"
		| "lion";
	clip?: ClipPin;
	cubes?: readonly EffectAsset[];
	mesh: EffectAsset;
	scripts: readonly EffectAsset[];
	shaders: readonly EffectAsset[];
	images: readonly (EffectAsset & { width: number; height: number })[];
}
export async function maskAssets({
	profile,
	signal,
}: {
	profile: MaskProfile;
	signal?: AbortSignal;
}) {
	if (profile.layout === "hair-lightning" && !segmentPaths({ mode: "hair" }))
		return;
	if (
		profile.clip &&
		!(await hasLayerClips({ profile: { ...profile, clips: [profile.clip] } }))
	)
		return;
	const files = await readEffectAssets({
		profile,
		signal,
		assets: [
			...profile.scripts,
			profile.mesh,
			...profile.shaders,
			...profile.images,
			...(profile.cubes ?? []),
		],
	});
	if (!files) return;
	const [mesh, ...material] = files.slice(profile.scripts.length);
	const imageEnd = profile.shaders.length + profile.images.length;
	const cubes = material.slice(imageEnd).map((data) => {
		const decoded = vfSamples({ data });
		if (!decoded || decoded.size > 128)
			throw new Error("Invalid effect colour cube.");
		return decoded;
	});
	return {
		cubes,
		scripts: files.slice(0, profile.scripts.length),
		geometry: faceGeometry({ bytes: mesh, crowd: true }),
		repeatFirst: profile.lumiFill && singleFaceIndices({ bytes: mesh }),
		shaders: material.slice(0, profile.shaders.length),
		images: material.slice(profile.shaders.length, imageEnd),
	};
}
interface Surface {
	graph: LayerGraph;
	width: number;
	height: number;
	geometry: ReturnType<typeof faceGeometry>;
}
export function faceCoverage({
	graph,
	width,
	height,
	geometry,
	mask,
	image = -3,
	opacity = 1,
	intensity = 1,
	scale = 1,
}: Surface & {
	mask: Buffer;
	image?: number;
	opacity?: number;
	intensity?: number;
	scale?: number;
}) {
	return graph.stage({
		width: Math.max(1, Math.ceil(width * scale)),
		height: Math.max(1, Math.ceil(height * scale)),
		geometry,
		vertex: faceSurfaceVertex,
		source: faceMaskFragment({ bytes: mask }),
		inputs: { surface: -1, u_FBOTexture: -2, sucaiImageTexture: image },
		uniforms: { canvas: [width, height], opacity, intensity },
		depthClear: "transparent-replace",
	});
}
export function glitterAngle({ seconds }: { seconds: number }) {
	const stamp = seekFaceTime({ seconds });
	return [0, 45, 25, 90][Math.floor((stamp * 25) / 2) % 4];
}
export function glitterMaterial({
	graph,
	width,
	height,
	geometry,
	shaders,
	controls,
}: Surface & {
	shaders: Buffer[];
	controls: number[];
}) {
	if (shaders.length !== 6 || controls.length !== 3)
		throw new Error("Incomplete glitter mask material.");
	const [mask, grade, edge, offsets, mix, spin] = shaders;
	const [filter, color, intensity] = controls;
	const span = Math.max(width, height, (width + height) * Math.SQRT1_2);
	const face = faceCoverage({
		graph,
		width,
		height,
		geometry,
		mask,
		intensity: 2,
	});
	const graded = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { u_src: 0, u_lut: -4 },
		uniforms: { u_intensity: filter },
	});
	const edges = graph.stage({
		...pairedShaders({ fragment: edge, vertex: offsets }),
		inputs: { u_tex: 0 },
		uniforms: {
			u_step_x: 1 / width,
			u_step_y: 1 / height,
			u_intensity: (3 * span * intensity) / (1000 * Math.SQRT2),
			u_exp: 0.5,
		},
	});
	graph.stage({
		...pairedShaders({
			fragment: mix,
			vertex: spin,
			replace: { u_sprite_rotation: "qClock.x" },
		}),
		inputs: { u_dst0: graded, u_src0: -5, u_msk0: edges, u_msk1: face },
		uniforms: {
			u_screen_size: [width, height],
			u_sprite_size: [span, span],
			u_color: color,
		},
		clock: ({ seconds }) => [glitterAngle({ seconds })],
	});
}

export async function openFaceMask({
	profile,
	width,
	height,
	frameRate,
	values,
	signal,
	readFace,
	matteWidth,
	matteHeight,
}: {
	frameRate: number;
	matteWidth: number;
	matteHeight: number;
	profile: MaskProfile;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	readFace: ({
		input,
		seconds,
	}: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}) {
	const [file, assets] = await Promise.all([
		lumiBinary(),
		maskAssets({ profile, signal }),
	]);
	if (!assets) throw new Error("Missing or invalid face mask assets.");
	const graph = layerGraph({ width, height });
	const controls = effectControls({ profile }).map(
		({ defaultValue }, i) => values[i] ?? defaultValue
	);
	if (profile.layout === "hair-lightning")
		return openHairLightning({
			profile,
			assets,
			file,
			graph,
			face: faceCoverage({
				graph,
				width,
				height,
				geometry: assets.geometry,
				mask: assets.shaders[0],
			}),
			controls,
			width,
			height,
			signal,
			readFace,
		});
	const textures = profile.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const images = await Promise.all(
		assets.images.map((bytes, i) =>
			decodeEffectImage({
				bytes,
				pixels: textures[i].width * textures[i].height,
				signal,
			})
		)
	);
	if (
		profile.layout === "diamond-bokeh" ||
		profile.layout === "neon-signal" ||
		profile.layout === "bubble-grid" ||
		profile.layout.startsWith("kira-") ||
		profile.lumiFill ||
		profile.layout === "pan-camera" ||
		profile.layout === "gradient-blur"
	)
		premultiplyRgba({
			pixels: images,
			rounding: profile.projection ? "byte" : "nearest",
		});
	if (profile.layout === "sharp-flash")
		premultiplyRgba({ pixels: images.slice(0, 1), rounding: "nearest" });
	const blossom = profile.layout === "blossom";
	const streams = profile.streams.length
		? await openTextureSequences({
				profile,
				width,
				height,
				signal,
				speed: blossom ? 0.5 + 1.5 * controls[3] : 1,
			})
		: undefined;
	let sample: FacePropSample | null = null;
	const surface = {
		current: () => sample,
		graph,
		width,
		height,
		geometry: assets.geometry,
		shaders: assets.shaders,
		controls,
	};
	let indices: ReturnType<typeof lionLayers> | undefined;
	const kira = profile.layout.startsWith("kira-");
	const scan = kira
		? openKiraPoints({
				width,
				height,
				pattern: profile.layout === "kira-fish" ? "fish" : "highlights",
			})
		: undefined;
	let count = 0;
	let feedback: ReturnType<typeof bubbleGlitter> | undefined;
	if (profile.layout === "cross-flash") {
		const coverage = faceCoverage({ ...surface, mask: assets.shaders[0] });
		faceCrossFlash({ ...surface, coverage, scripts: assets.scripts });
	} else if (profile.layout === "diamond-bokeh") {
		if (
			!profile.clip ||
			!profile.requiresMatte ||
			textures.length !== 9 ||
			assets.shaders.length !== 12
		)
			throw new Error("Invalid diamond textures.");
		const coverage = faceCoverage({
			...surface,
			mask: assets.shaders[0],
			scale: 0.25,
		});
		diamondBokeh({ ...surface, coverage });
	} else if (profile.layout === "neon-signal") {
		if (
			streams?.textures.length !== 2 ||
			textures.length !== 5 ||
			!assets.scripts[0] ||
			assets.shaders.length !== 26
		)
			throw new Error("Invalid neon signal textures.");
		const coverage = faceCoverage({ ...surface, mask: assets.shaders[12] });
		indices = neonSignal({
			...surface,
			coverage,
			animation: assets.scripts[0],
		});
	} else if (profile.layout === "bubble-grid")
		feedback = bubbleGlitter({ ...surface, frameRate });
	else if (profile.layout === "kira-fish")
		fishGlitter({ ...surface, active: () => count });
	else if (profile.layout === "kira-love")
		loveGlitter({ ...surface, active: () => count });
	else if (profile.layout === "kira-butterfly")
		butterflyGlitter({ ...surface, active: () => count });
	else if (profile.layout === "kira-gold")
		goldGlitter({ ...surface, active: () => count });
	else if (profile.layout === "glass") {
		if (
			assets.shaders.length !== 24 ||
			assets.images.length !== 6 ||
			!assets.scripts[0]
		)
			throw new Error("Invalid glass material.");
		invisibleGlass({
			...surface,
			values,
			script: assets.scripts[0],
			coverage: () => faceCoverage({ ...surface, mask: assets.shaders[21] }),
		});
	} else if (profile.layout === "lion") {
		if (streams?.textures.length !== 2 || textures.length !== 0)
			throw new Error("Invalid lion texture sequence.");
		indices = lionLayers({ ...surface, animation: assets.scripts[0] });
	} else if (blossom) {
		if (
			!profile.requiresMatte ||
			assets.cubes.length !== 2 ||
			textures.length !== 1 ||
			streams?.textures.length !== 3
		)
			throw new Error("Missing blossom textures.");
		const coverage = faceCoverage({
			...surface,
			mask: assets.shaders[0],
			scale: 0.3,
		});
		blossomMaterial({ ...surface, coverage });
	} else if (
		profile.layout === "gradient-blur" ||
		profile.layout === "sharp-flash"
	) {
		const coverage = faceCoverage({
			...surface,
			mask: assets.shaders[0],
			scale:
				profile.layout === "sharp-flash" ? 0.3 : 180 / Math.min(width, height),
		});
		if (profile.layout === "gradient-blur")
			faceGradientGraph({ ...surface, coverage, values });
		else
			faceSharpFlash({ ...surface, coverage, values, scripts: assets.scripts });
	} else if (profile.layout === "fan")
		fanLayers({ ...surface, animation: assets.scripts[0] });
	else if (profile.layout === "alternating")
		alternatingGlow({ ...surface, animation: assets.scripts[0] });
	else if (profile.layout === "shades") sunglasses(surface);
	else if (profile.layout === "glitter") glitterMaterial(surface);
	else {
		const coverage = faceCoverage({ ...surface, mask: assets.shaders[0] });
		const camera = { ...surface, values, coverage };
		if (profile.layout === "analog-tape") {
			// Without a slider event the tape material retains its initial pitch, grade and edge gain.
			analogTapeGraph({ ...camera, frameRate });
		} else if (profile.layout === "pan-camera")
			facePanGraph({ ...camera, animation: assets.scripts[1] });
		else if (profile.layout === "zoom-exposure") faceExposureGraph(camera);
		else faceElasticGraph({ ...camera, animation: assets.scripts[0] });
	}
	const empty = Buffer.alloc(crowdSurface.width * 4);
	return openMaskWorker({
		profile,
		file,
		width,
		height,
		signal,
		material: {
			history: feedback?.history,
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [
				crowdSurface,
				{ width: 1, height: 1 },
				...textures,
				...assets.cubes.map(({ size }) => ({
					width: size,
					height: size,
					rgbCube: true,
				})),
				...(scan ? [kiraSurface] : []),
				...(streams?.textures ?? []),
				...(profile.requiresMatte
					? [{ width: matteWidth, height: matteHeight, stream: true }]
					: []),
			],
		},
		pixels: [
			Buffer.alloc(
				4,
				kira ||
					profile.layout === "diamond-bokeh" ||
					blossom ||
					profile.layout === "analog-tape" ||
					profile.layout === "elastic-flash" ||
					profile.layout === "zoom-exposure"
					? 255
					: 0
			),
			...images,
			...assets.cubes.map(({ rgb }) => rgb),
			...graph.geometry,
		],
		prepare: async ({ input, seconds, duration }) => {
			sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			const vertices = sample?.points.length
				? surfacePacket({
						sample,
						crowd: true,
						repeatFirst: assets.repeatFirst,
					})
				: empty;
			const spots = scan?.({ input });
			count = spots?.count ?? 0;
			const action = feedback?.advance({ seconds, duration });
			const timing = graph.timing({ time: seconds, seconds, duration });
			const packets = [
				timing,
				...(action === undefined ? [] : [Buffer.from([action])]),
				Buffer.from([1]),
				vertices,
			];
			if (spots) packets.push(Buffer.from([1]), spots.bytes);
			const layers = streams
				? (
						await streams.prepare({
							seconds,
							timing,
							indices: indices?.({ seconds }),
						})
					).slice(1)
				: [];
			if (!profile.requiresMatte) return [...packets, ...layers];
			return [
				...packets,
				...layers,
				Buffer.from([1]),
				packedMatte({ sample, length: matteWidth * matteHeight }),
			];
		},
	});
}
