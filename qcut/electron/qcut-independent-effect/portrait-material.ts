import { portraitHairGraph } from "./portrait-hair.js";
import { disturbanceGraph } from "./portrait-disturbance.js";
import { doorGraph } from "./portrait-door.js";
import { createSkinPlane } from "./portrait-skin-plane.js";
import { portraitTemporalGraph } from "./portrait-temporal-graph.js";
import { shardsGraph } from "./portrait-shards.js";
import { electricOutlineGraph } from "./portrait-electric-outline.js";
import { betamaxGraph } from "./portrait-betamax.js";
import { cameraPortrait } from "./camera-portrait.js";
import { digitalCameraGraph } from "./portrait-digital.js";
import { portraitMatteGraph } from "./portrait-matte-graph.js";
import { entranceGraph } from "./portrait-entrance.js";
import type { FollowFace } from "./follow-crop.js";
import { applyPortraitAlpha } from "./portrait-alpha.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { portraitMaterial, type Portrait } from "./portrait-assets.js";
export { portraitMaterial };
import { faceWarpLayer } from "./face-warp.js";
import { projectionGraph } from "./face-projection.js";
import { faceCardGraph } from "./face-card.js";
import { faceLensGraph } from "./face-lens.js";
import { portraitSweepGraph } from "./portrait-sweep.js";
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
import { splitGraph } from "./portrait-split.js";
import { sinkGraph } from "./portrait-sink.js";
import { beamGraph } from "./portrait-beam.js";
import { pencilGraph } from "./portrait-pencil.js";
import { strokeGraph } from "./portrait-stroke.js";
import { portraitCloneGraph } from "./portrait-clone.js";
import { portraitMaskStream } from "./portrait-mask-stream.js";
import { portraitSurfaceGraph } from "./portrait-surface.js";
import { billboardGraph } from "./portrait-billboard.js";
import { portraitLightGraph } from "./portrait-light.js";
import { portraitLumiGraph } from "./portrait-lumi.js";
import { portraitVideoGraph } from "./portrait-video.js";
import type { LayerGraph } from "./layer-composition.js";
import { type ClipPin, openLayerClips } from "./layer-video.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { instantBlurGraph } from "./instant-blur.js";
import { lumiBinary } from "./lumi-host.js";
import { openFrameWorker } from "./lumi-session.js";
import { portraitEdgeGraph } from "./portrait-edge.js";
import { portraitLayerGraph } from "./portrait-layer.js";
import { portraitOverlayGraph } from "./portrait-overlay.js";

import { portraitSequenceGraph } from "./portrait-sequence.js";
import { historyStep } from "./seek-graph.js";
import { openTextureSequences } from "./seek-stream.js";
import { decodeEffectImage } from "./texture-asset.js";

import { portraitCameraGraph } from "./portrait-camera.js";

import { ribbonGraph } from "./portrait-ribbon.js";

import { portraitFlashCamera } from "./portrait-flash-camera.js";
import { pulseGraph } from "./portrait-pulse.js";
import { collageGraph } from "./portrait-collage.js";
import { portraitRaysGraph } from "./portrait-rays.js";
import { erasureGraph } from "./portrait-erasure.js";
interface PortraitFootage extends LayerGraph {
	activeClips?: readonly ClipPin[];
	indices: (stamp: { seconds: number; duration: number }) => {
		clips: number[];
		streams: number[];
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
	readFocus,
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
	readFocus?: () => FollowFace | undefined;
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
	const pixels = await Promise.all(
		assets.textures.map(({ width, height }, i) =>
			decodeEffectImage({
				bytes: assets.pixels[i],
				pixels: width * height,
				signal,
			})
		)
	);
	applyPortraitAlpha({ profile, pixels });
	const door =
		profile.kind === "portrait-door"
			? doorGraph({ ...options, mask: pixels[0], readFace })
			: undefined;
	const betamax =
		profile.kind === "portrait-betamax"
			? betamaxGraph({ ...options, clip: profile.clips[0] })
			: undefined;
	const temporal =
		door ??
		betamax ??
		ribbon ??
		portraitTemporalGraph({
			...options,
			profile,
			frameRate,
			readPose,
			readFace,
			textures: assets.textures,
		});
	const rays =
		profile.kind === "portrait-rays"
			? portraitRaysGraph({ ...options, profile, frameRate })
			: undefined;
	const entrance =
		profile.kind === "portrait-entrance"
			? entranceGraph({ ...options, profile, frameRate })
			: undefined;
	const stroke =
		door ??
		(profile.kind === "portrait-shards"
			? shardsGraph({
					...options,
					mesh: assets.mesh,
					poses: assets.poses,
					controller: assets.controller,
				})
			: undefined) ??
		(profile.kind === "portrait-electric-outline"
			? electricOutlineGraph(options)
			: undefined) ??
		entrance ??
		rays ??
		(profile.kind === "portrait-pencil"
			? pencilGraph(options)
			: profile.kind === "portrait-stroke"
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
	const camera = cameraPortrait({ ...options, profile, readFace, frameRate });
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
			case "portrait-hair":
				return portraitHairGraph({ ...options, readFace, profile });
			case "face-card":
				return faceCardGraph({ ...options, profile, readFace });
			case "face-lens":
				return faceLensGraph({
					...options,
					controller: assets.controller,
					profile,
					frameRate,
					readFace,
					readFocus,
				});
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
	const video: PortraitFootage | undefined =
		entrance ??
		(profile.kind === "portrait-disturbance"
			? disturbanceGraph({ ...options, mesh: assets.mesh })
			: undefined) ??
		(profile.kind === "portrait-eraser"
			? erasureGraph({ ...options, profile, readFace, readMask, frameRate })
			: undefined) ??
		(profile.kind === "portrait-billboard"
			? billboardGraph({ ...options, profile, readFace })
			: profile.kind === "portrait-light"
				? portraitLightGraph({ ...options, profile })
				: profile.kind === "portrait-video"
					? portraitVideoGraph({ ...options, profile, frameRate })
					: profile.kind === "portrait-surface"
						? portraitSurfaceGraph({ ...options, profile, frameRate })
						: profile.kind === "portrait-lumi"
							? portraitLumiGraph({
									...options,
									profile,
									frameRate,
									readFace,
									mesh: assets.mesh,
								})
							: undefined);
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
		(profile.kind === "portrait-digital"
			? digitalCameraGraph(options)
			: undefined) ??
		portraitMatteGraph({
			...options,
			kind: profile.kind,
			readMask,
			frameRate,
			controller: assets.controller,
		}) ??
		(profile.kind === "portrait-flash-camera"
			? portraitFlashCamera({ ...options, profile })
			: undefined) ??
		(profile.kind === "portrait-pulse"
			? pulseGraph({ ...options, profile, readMask })
			: undefined) ??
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
		camera ??
		overlay ??
		(profile.kind === "rgb-outline" || profile.kind === "backdrop-trail"
			? portraitEdgeGraph({ ...options, kind: profile.kind })
			: instantBlurGraph(options));
	const step = historyStep({ frameRate });
	const plane = portraitMaskStream({ first, profile });
	const skin =
		"requiresSkin" in profile && profile.requiresSkin
			? createSkinPlane({ width, height })
			: undefined;
	const clipsToRead =
		video?.activeClips ??
		rays?.clips ??
		("clips" in profile ? profile.clips : []);
	const clips = clipsToRead.length
		? await openLayerClips({ profile, clips: clipsToRead, signal })
		: undefined;
	try {
		const worker = openFrameWorker({
			width,
			height,
			signal,
			file,
			pixels: [
				...pixels,
				...assets.cubes.map(({ pixels }) => pixels),
				...graph.geometry,
			],
			material: {
				textures: [
					...(deformation ? [deformation.texture] : []),
					...(plane ? [plane.texture] : []),
					...(skin ? [skin.texture] : []),
					...(stroke ? [stroke.data.texture] : []),
					...assets.textures,
					...assets.cubes.map(({ texture }) => texture),
					...(streams?.textures ?? []),
					...(clips?.textures ?? []),
				],
				passes: graph.passes,
				clockSlots: graph.clockSlots,
				extendedClock: true,
				...(temporal ? { history: temporal.history } : {}),
			},
			prepare: async ({ input, seconds, duration }) => {
				if (plane) {
					const mask = readMask();
					plane.update({ mask });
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
					: plane
						? [...clock, Buffer.of(1), plane.data]
						: clock;
				if (skin) chunks.push(Buffer.of(1), await skin.prepare({ input }));
				if (stroke) chunks.push(Buffer.of(1), stroke.data.bytes);
				if (!streams && !clips) return chunks;
				const frames = video?.indices(stamp);
				const [updates, changeSet] = await Promise.all([
					streams?.prepare({
						seconds,
						timing: clock[0],
						indices: overlay
							? [overlay.at(stamp).index]
							: (camera?.indices?.(stamp) ??
								body?.indices() ??
								sequence?.indices(stamp) ??
								layers?.indices(stamp) ??
								frames?.streams),
					}),
					clips?.prepare({
						indices:
							betamax?.indices(stamp) ??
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
		if (!clips && !skin) return worker;
		let closing: Promise<void> | undefined;
		return {
			...worker,
			close() {
				closing ??= Promise.all([
					worker.close(),
					clips?.close(),
					skin?.close(),
				]).then(() => {});
				return closing;
			},
		};
	} catch (error) {
		await Promise.all([clips?.close(), skin?.close()]);
		throw error;
	}
}
