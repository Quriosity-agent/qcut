import { premultiplyRgba } from "./layer-alpha.js";
import { premultiplyInk } from "./portrait-ink.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { warpAssets } from "./warp-asset.js";
import { faceWarpLayer } from "./face-warp.js";
import { projectionGraph } from "./face-projection.js";
import { faceCardGraph } from "./face-card.js";
import { faceLensGraph } from "./face-lens.js";
import { portraitSweepGraph } from "./portrait-sweep.js";
import { bodyTrailGraph } from "./body-trail.js";
import { bodyElectricGraph } from "./body-electric.js";
import { portraitNeonGraph } from "./portrait-neon.js";
import { bodyGeometryGraph } from "./body-geometry.js";
import { portraitArcGraph } from "./portrait-arc.js";
import { portraitScanGraph } from "./portrait-scan.js";
import { portraitAngelGraph } from "./portrait-angel.js";
import { bodyWaveGraph } from "./body-wave.js";
import { bodyMountGraph } from "./body-mount.js";
import { bodyShoulderGraph } from "./body-shoulder.js";
import { bodyCloneGraph } from "./body-clone.js";
import { bodyBeamGraph } from "./body-beam.js";
import { bodyPairGraph } from "./body-pair.js";
import { bodyEmitterGraph } from "./body-emitter.js";
import { bodySceneGraph } from "./body-scene.js";
import { bodyTechGraph } from "./body-tech.js";
import { bodyTriggerGraph } from "./body-trigger.js";
import { bodyAnchorGraph } from "./body-anchor.js";
import type { BodyPose } from "./effect-pose.js";
import { paperGraph } from "./portrait-paper.js";
import { splitGraph } from "./portrait-split.js";
import { sinkGraph } from "./portrait-sink.js";
import { beamGraph } from "./portrait-beam.js";
import { strokeGraph } from "./portrait-stroke.js";
import { portraitCloneGraph } from "./portrait-clone.js";
import { updatePortraitMask } from "./portrait-cutout.js";
import { portraitSurfaceGraph } from "./portrait-surface.js";
import { billboardGraph } from "./portrait-billboard.js";
import { portraitLightGraph } from "./portrait-light.js";
import { portraitLumiGraph } from "./portrait-lumi.js";
import { portraitVideoGraph } from "./portrait-video.js";
import { hasLayerClips, openLayerClips } from "./layer-video.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { freezeGraph } from "./portrait-freeze.js";
import { plumeGraph } from "./portrait-plume.js";
import { auraGraph } from "./aura-graph.js";
import { instantBlurGraph } from "./instant-blur.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { portraitEdgeGraph } from "./portrait-edge.js";
import { portraitLayerGraph } from "./portrait-layer.js";
import { portraitOverlayGraph } from "./portrait-overlay.js";
import type { PORTRAIT_PROFILES } from "./portrait-presets.js";
import { portraitSequenceGraph } from "./portrait-sequence.js";
import { phantomGraph } from "./portrait-phantom.js";
import { portraitThermalGraph } from "./portrait-thermal.js";
import { historyStep } from "./seek-graph.js";
import { hasTextureSequences, openTextureSequences } from "./seek-stream.js";
import { decodeEffectImage, readEffectAsset } from "./texture-asset.js";

import { reversalImages } from "./portrait-reversal.js";
import { portraitCameraGraph } from "./portrait-camera.js";

import { ribbonGraph } from "./portrait-ribbon.js";

import { collageGraph } from "./portrait-collage.js";
import { portraitRaysGraph } from "./portrait-rays.js";
type Portrait = (typeof PORTRAIT_PROFILES)[number];

export async function portraitMaterial({
	profile,
	signal,
	canvas,
}: {
	profile: Portrait;
	canvas?: { width: number; height: number };
	signal?: AbortSignal;
}) {
	const { effectId, packageHash } = profile;
	const load = ({
		segments,
		size,
		sha256,
	}: {
		segments: readonly string[];
		size: number;
		sha256: string;
	}) =>
		readEffectAsset({
			effectId,
			packageHash,
			segments: [...segments],
			size,
			sha256,
			signal,
		});
	const images =
		profile.kind === "portrait-camera" &&
		profile.layout === "reversal" &&
		canvas
			? reversalImages({ ...canvas, images: profile.images })
			: profile.kind === "aura"
				? [{ ...profile.noise, width: 125, height: 125 }]
				: "images" in profile
					? profile.images
					: [];
	const [
		script,
		shaders,
		pixels,
		sequences,
		validClips,
		timeline,
		controller,
		mesh,
		warp,
	] = await Promise.all([
		load(profile.script),
		Promise.all(profile.shaders.map(load)),
		Promise.all(images.map(load)),
		"streams" in profile ? hasTextureSequences({ profile }) : true,
		"clips" in profile ? hasLayerClips({ profile }) : true,
		"timeline" in profile && profile.kind === "body-trail"
			? load(profile.timeline)
			: true,
		"controller" in profile ? load(profile.controller) : true,
		profile.kind === "portrait-angel" ? load(profile.mesh) : undefined,
		"warp" in profile
			? warpAssets({
					profile: { ...profile.warp, effectId, packageHash },
					signal,
				})
			: undefined,
	]);
	if (
		warp === null ||
		mesh === null ||
		!validClips ||
		!timeline ||
		!controller ||
		!sequences ||
		!script ||
		!shaders.every((b) => b !== null) ||
		!pixels.every((b) => b !== null)
	)
		return null;
	return {
		script,
		mesh,
		warp,
		shaders,
		pixels,
		textures: images.map(({ width, height }) => ({ width, height })),
	};
}

export async function openPortrait({
	profile,
	width,
	height,
	values,
	signal,
	frameRate,
	first,
	readMask,
	readPose,
	readFace,
}: {
	profile: Portrait;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	frameRate: number;
	first?: Pick<SkinMaskFrame, "width" | "height">;
	readMask: () => SkinMaskFrame;
	readPose?: () => BodyPose | null;
	readFace?: () => FacePropSample | null;
}) {
	const [assets, file] = await Promise.all([
		portraitMaterial({ profile, signal, canvas: { width, height } }),
		lumiBinary(),
	]);
	if (!assets) throw new Error("Missing or invalid portrait effect material.");
	if (profile.requiresMatte && !first)
		throw new Error("Missing portrait layout.");
	const maskWidth = first?.width ?? 0;
	const maskHeight = first?.height ?? 0;
	const deformation = assets.warp
		? faceWarpLayer({ width, height, template: assets.warp, tracked: true })
		: undefined;
	const uploadMatte = first && profile.kind !== "face-projection";
	const options = {
		width,
		height,
		maskWidth,
		maskHeight,
		values,
		shaders: assets.shaders,
		script: assets.script,
	};
	const ribbon =
		profile.kind === "portrait-ribbon"
			? ribbonGraph({ ...options, profile, frameRate })
			: undefined;
	const temporal =
		ribbon ??
		(profile.kind === "body-trail"
			? bodyTrailGraph({ ...options, profile, readPose })
			: profile.kind === "portrait-freeze"
				? freezeGraph({ ...options, profile })
				: profile.kind === "portrait-plume"
					? plumeGraph({ ...options, profile })
					: profile.kind === "portrait-phantom"
						? phantomGraph({ ...options, profile })
						: profile.kind === "portrait-pass" && profile.layout === "paper"
							? paperGraph({ ...options, frameRate })
							: profile.kind === "portrait-thermal"
								? portraitThermalGraph({
										...options,
										gradient: profile.images.length > 1,
									})
								: profile.kind === "aura"
									? auraGraph({
											...options,
											noiseWidth: assets.textures[0].width,
											noiseHeight: assets.textures[0].height,
										})
									: undefined);
	const rays =
		profile.kind === "portrait-rays"
			? portraitRaysGraph({ ...options, profile, frameRate })
			: undefined;
	const stroke =
		rays ??
		(profile.kind === "portrait-stroke"
			? strokeGraph({ ...options, profile })
			: undefined);
	const clone =
		profile.kind === "portrait-clone"
			? portraitCloneGraph({ ...options, profile })
			: undefined;
	const layers =
		profile.kind === "portrait-layer"
			? portraitLayerGraph({ ...options, profile })
			: undefined;
	const sequence =
		profile.kind === "portrait-sequence"
			? portraitSequenceGraph({ ...options, profile })
			: undefined;
	const overlay =
		profile.kind === "portrait-overlay" || profile.kind === "sound-wave"
			? portraitOverlayGraph({ ...options, profile, frameRate })
			: undefined;
	const streams =
		"streams" in profile
			? await openTextureSequences({ profile, width, height, signal })
			: undefined;
	if ("streams" in profile && profile.streams.length && !streams)
		throw new Error("Missing portrait animation.");
	const body = (() => {
		switch (profile.kind) {
			case "face-projection":
				return projectionGraph({
					deformation,
					...options,
					profile,
					readFace,
					frameRate,
					readMask,
				});
			case "face-card":
				return faceCardGraph({ ...options, profile, readFace });
			case "face-lens":
				return faceLensGraph({ ...options, profile, frameRate, readFace });
			case "portrait-sweep":
				return portraitSweepGraph({ ...options, profile, frameRate });
			case "body-electric":
				return bodyElectricGraph({ ...options, profile, readPose });
			case "portrait-neon":
				return portraitNeonGraph({ ...options, profile, frameRate });
			case "body-geometry":
				return bodyGeometryGraph({
					...options,
					profile,
					frameRate,
					readPose,
					readFace,
				});
			case "portrait-arc":
				return portraitArcGraph({ ...options, profile, frameRate });
			case "portrait-scan":
				return portraitScanGraph({ ...options, profile, frameRate, readPose });
			case "portrait-angel":
				return portraitAngelGraph({
					...options,
					profile,
					frameRate,
					readFace,
					mesh: assets.mesh,
				});
			case "body-wave":
				return bodyWaveGraph({
					...options,
					profile,
					frameRate,
					readFace,
					readPose,
				});
			case "body-mount":
				return bodyMountGraph({
					...options,
					profile,
					readPose,
					readFace,
					frameRate,
				});
			case "body-shoulder":
				return bodyShoulderGraph({ ...options, profile, readPose });
			case "body-clone":
				return bodyCloneGraph({ ...options, readPose });
			case "body-beam":
				return bodyBeamGraph({ ...options, profile, readFace, readPose });
			case "body-pair":
				return bodyPairGraph({ ...options, profile, readPose });
			case "body-emitter":
				return bodyEmitterGraph({ ...options, profile, readPose, frameRate });
			case "body-scene":
				return bodySceneGraph({ ...options, profile, readPose, frameRate });
			case "body-tech":
				return bodyTechGraph({ ...options, profile, readPose });
			case "body-trigger":
				return bodyTriggerGraph({ ...options, profile, readPose });
			case "body-anchor":
				return bodyAnchorGraph({
					...options,
					profile,
					readFace,
					readPose,
					frameRate,
				});
			default:
				return;
		}
	})();
	const video =
		profile.kind === "portrait-billboard"
			? billboardGraph({ ...options, profile, readFace })
			: profile.kind === "portrait-light"
				? portraitLightGraph({ ...options, profile })
				: profile.kind === "portrait-video"
					? portraitVideoGraph({ ...options, profile, frameRate })
					: profile.kind === "portrait-surface"
						? portraitSurfaceGraph({ ...options, profile, frameRate })
						: profile.kind === "portrait-lumi"
							? portraitLumiGraph({ ...options, profile, frameRate })
							: undefined;
	const split =
		profile.kind === "portrait-split"
			? splitGraph({ ...options, frameRate, profile })
			: undefined;
	const pass =
		profile.kind === "portrait-pass" && profile.layout !== "paper"
			? (profile.layout === "sink" ? sinkGraph : beamGraph)({
					...options,
					frameRate,
				})
			: undefined;
	const graph =
		(profile.kind === "portrait-collage"
			? collageGraph({ ...options, profile })
			: undefined) ??
		(profile.kind === "portrait-camera"
			? portraitCameraGraph({ ...options, profile, frameRate })
			: undefined) ??
		split ??
		pass ??
		stroke ??
		body ??
		video ??
		clone ??
		temporal ??
		layers ??
		sequence ??
		overlay ??
		(profile.kind === "rgb-outline" || profile.kind === "backdrop-trail"
			? portraitEdgeGraph({ ...options, kind: profile.kind })
			: instantBlurGraph(options));
	const pixels = await Promise.all(
		assets.textures.map(({ width, height }, i) =>
			decodeEffectImage({
				bytes: assets.pixels[i],
				pixels: width * height,
				signal,
			})
		)
	);
	if (profile.kind === "portrait-camera" && profile.layout === "reversal") {
		// Only the outer frame is a premultiplied plate. The film grain uses straight RGB.
		premultiplyRgba({ pixels: pixels.slice(-1), rounding: "byte" });
	}
	if (profile.kind === "portrait-collage" && profile.layout === "torn")
		premultiplyRgba({ pixels, rounding: "byte" });
	if (profile.kind === "portrait-stroke" && profile.layout === "ink")
		premultiplyInk({ pixels });
	if (
		profile.kind === "body-beam" ||
		profile.kind === "body-trail" ||
		(profile.kind === "portrait-stroke" && profile.layout === "chant")
	)
		premultiplyRgba({ pixels });
	const step = historyStep({ frameRate });
	const plane = Buffer.alloc(uploadMatte ? maskWidth * maskHeight * 4 : 0);
	const expanded = new Uint32Array(
		plane.buffer,
		plane.byteOffset,
		plane.length / 4
	);
	const clipsToRead = rays?.clips ?? ("clips" in profile ? profile.clips : []);
	const clips = clipsToRead.length
		? await openLayerClips({ profile, clips: clipsToRead, signal })
		: undefined;
	try {
		const worker = openFrameWorker({
			width,
			height,
			signal,
			file,
			pixels: [...pixels, ...graph.geometry],
			material: {
				textures: [
					...(deformation ? [deformation.texture] : []),
					...(uploadMatte
						? [{ width: maskWidth, height: maskHeight, stream: true }]
						: []),
					...(stroke ? [stroke.data.texture] : []),
					...assets.textures,
					...(streams?.textures ?? []),
					...(clips?.textures ?? []),
				],
				passes: graph.passes,
				clockSlots: graph.clockSlots,
				extendedClock: true,
				...(temporal ? { history: temporal.history } : {}),
			},
			prepare: async ({ seconds, duration }) => {
				if (uploadMatte) {
					const mask = readMask();
					if (
						mask.orientation !== "top-left" ||
						mask.width !== maskWidth ||
						mask.height !== maskHeight
					)
						throw new Error("Unexpected portrait matte layout.");
					updatePortraitMask({
						bytes: mask.bytes,
						expanded,
						retainOnEmpty:
							(profile.kind === "portrait-lumi" &&
								(profile.layout === "roses" || profile.layout === "clouds")) ||
							(profile.kind === "portrait-surface" &&
								profile.layout === "halo"),
					});
					const outline = { seconds, duration, bytes: mask.bytes };
					(clone ?? stroke ?? ribbon)?.update(outline);
				}
				const stamp = { seconds, duration };
				body?.update(stamp);
				const warped =
					deformation && "warp" in profile
						? deformation.next({
								sample: readFace?.() ?? null,
								strength: profile.warp.strength,
							})
						: undefined;
				const change = step(stamp);
				const clock = temporal
					? [temporal.historyTiming({ ...stamp, change }), Buffer.of(change)]
					: [graph.timing({ ...stamp, time: seconds })];
				const chunks = warped
					? [...clock, Buffer.of(1), warped]
					: uploadMatte
						? [...clock, Buffer.of(1), plane]
						: clock;
				if (stroke) chunks.push(Buffer.of(1), stroke.data.bytes);
				if (!streams && !clips) return chunks;
				const frames = video?.indices(stamp);
				const [updates, changeSet] = await Promise.all([
					streams?.prepare({
						seconds,
						timing: clock[0],
						indices: overlay
							? [overlay.at(stamp).index]
							: (body?.indices() ??
								sequence?.indices(stamp) ??
								layers?.indices(stamp) ??
								frames?.streams),
					}),
					clips?.prepare({
						indices:
							rays?.indices(stamp) ??
							ribbon?.indices(stamp) ??
							frames?.clips ??
							[],
					}),
				]);
				changeSet?.commit();
				return [
					...chunks,
					...(updates?.slice(1) ?? []),
					...(changeSet?.packets ?? []),
				];
			},
		});
		if (!clips) return worker;
		let closing: Promise<void> | undefined;
		return {
			...worker,
			close() {
				closing ??= Promise.all([worker.close(), clips.close()]).then(() => {});
				return closing;
			},
		};
	} catch (error) {
		await clips?.close();
		throw error;
	}
}
