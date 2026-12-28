import type { MaskProfile, maskAssets } from "./face-mask.js";
import { decodeBoothArt } from "./face-booth-paint.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { LayerGraph } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { animatedVertex, rigBatch } from "./rig-batch.js";
import { animatedHierarchy } from "./rig-binding.js";
import { rigLens } from "./head-rig.js";
import { fragment } from "./seek-graph.js";
import { openTextureSequences } from "./seek-stream.js";
import { openSegmentStream } from "./segment-stream.js";
import { crowdSurface, surfacePacket } from "./tint-surface.js";

type Assets = NonNullable<Awaited<ReturnType<typeof maskAssets>>>;
interface Options {
	width: number;
	height: number;
	file: string;
	graph: LayerGraph;
	face: number;
	signal: AbortSignal;
	profile: MaskProfile;
	assets: Assets;
	controls: number[];
	readFace: (frame: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<FacePropSample | null>;
}

export function lightningSettings({
	controls,
}: {
	controls: readonly number[];
}) {
	if (
		controls.length !== 4 ||
		!controls.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
	)
		throw new RangeError("Invalid lightning controls.");
	const [hue, rate, opacity, grade] = controls;
	return { hue, speed: rate * 4, opacity, grade };
}

export function lightningShader({ bytes }: { bytes: Buffer }) {
	// The face shader interpolates the vertex projection, including its perspective divide.
	return fragment({ bytes })
		.replace("in vec2 vUv;", "in vec2 varTexcoord0,varScreenCoord;")
		.replace(
			"#define v_uv0 vUv",
			"#define v_uv0 vec2(varTexcoord0.x,1.-varTexcoord0.y)"
		)
		.replace("#define v_uv1 vUv", "#define v_uv1 (varScreenCoord*.5+.5)")
		.replace("hair.a", "hair.r")
		.replace("void main () {", "void main () {if(!gl_FrontFacing)discard;");
}

export async function openHairLightning({
	profile,
	assets,
	controls,
	graph,
	face,
	file,
	width,
	height,
	signal,
	readFace,
}: Options) {
	if (
		assets.shaders.length !== 4 ||
		assets.scripts.length !== 5 ||
		assets.images.length !== 2 ||
		profile.projection !== "sprite"
	)
		throw new RangeError("Incomplete lightning material.");
	const { hue, speed, opacity, grade } = lightningSettings({ controls });
	const [streams, images] = await Promise.all([
		openTextureSequences({ profile, width, height, signal, speed }),
		Promise.all(
			profile.images.map((image, i) =>
				decodeBoothArt({ image, bytes: assets.images[i], signal })
			)
		),
	]);
	if (streams?.textures.length !== 1)
		throw new Error("Missing lightning animation.");
	const [, filter, lightning] = assets.shaders;
	const base = graph.stage({
		inputs: { u_src: 0, u_lut: -4 },
		uniforms: { u_intensity: grade },
		source: fragment({ bytes: filter }),
	});
	const hierarchy = animatedHierarchy({
		scene: assets.scripts[2],
		clips: new Map(),
	});
	const head = rigBatch({
		parts: [{ node: 6, color: 0, bytes: assets.scripts[3] }],
		hierarchy,
		anchor: 5,
	});
	const glow = graph.stage({
		vertex: animatedVertex({ rows: head.rows }),
		source: lightningShader({ bytes: lightning }),
		geometry: head.geometry,
		depthClear: "transparent-replace",
		inputs: {
			_BaseTex: base,
			_FaceTex: face,
			_HairTex: -7,
			_MainTex: -6,
			attributesImage: -5,
		},
		uniforms: {
			u_opacity: opacity,
			u_hue: hue,
			lens: rigLens({ width, height, vertical: false }),
		},
		samples: [
			{ name: "transforms", width: 4, count: head.rows, sample: head.sample },
		],
	});
	graph.blend({ background: base, foreground: glow });
	const empty = Buffer.alloc(crowdSurface.width * 4);
	const hair = openSegmentStream({ mode: "hair", width, height, signal });
	try {
		const worker = openFrameWorker({
			file,
			width,
			height,
			signal,
			material: {
				passes: graph.passes,
				clockSlots: graph.clockSlots,
				extendedClock: true,
				textures: [
					crowdSurface,
					{ width: 1, height: 1 },
					...profile.images.map(({ width, height }) => ({ width, height })),
					head.texture,
					...streams.textures,
					hair.texture,
				],
			},
			pixels: [Buffer.alloc(4), ...images, head.pixels, ...graph.geometry],
			async prepare({ input, seconds, duration }) {
				const [sample, alpha] = await Promise.all([
					readFace({ input, seconds }),
					hair.prepare({ input }),
				]);
				signal.throwIfAborted();
				// Timing packs the transform values for this draw. Update the pose before sampling it.
				head.update({ camera: sample?.camera });
				const timing = graph.timing({ time: seconds, seconds, duration });
				const animation = await streams.prepare({ seconds, timing });
				const surface = sample?.points.length
					? surfacePacket({ sample, crowd: true })
					: empty;
				return [
					timing,
					Buffer.of(1),
					surface,
					...animation.slice(1),
					Buffer.of(1),
					alpha,
				];
			},
		});
		return {
			...worker,
			async close() {
				await Promise.all([worker.close(), hair.close()]);
			},
		};
	} catch (error) {
		await hair.close();
		throw error;
	}
}
