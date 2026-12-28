import { portraitDispersion } from "./portrait-dispersion.js";
import { portraitBeamShake } from "./portrait-beam-shake.js";
import { portraitGlitterFall } from "./portrait-glitter-fall.js";
import { portraitFlashZoom } from "./portrait-flash-zoom.js";
import { portraitThunderGraph } from "./portrait-thunder.js";
import { portraitLightningGraph } from "./portrait-lightning.js";
import { portraitBokehGraph } from "./portrait-depth-bokeh.js";
import { openSegmentStream } from "./segment-stream.js";
import { portraitRelightGraph } from "./portrait-relight.js";
import { openDepth } from "./depth-stream.js";
import { portraitDepthGraph } from "./portrait-depth.js";
import { openBreakout } from "./body-breakout.js";
import { openDoodle } from "./portrait-doodle.js";
import { openIxus } from "./portrait-ixus-session.js";
import { openParsing } from "./portrait-parsing.js";
import { openMotionEcho } from "./motion-echo.js";
import { openCurtain } from "./audio-curtain.js";
import { openPetals } from "./portrait-petals.js";
import { openAudioParticles } from "./audio-particles.js";
import { trackedPortraitGraph } from "./portrait-tracked.js";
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
import { lightingFlowLibrary, lumiBinary } from "./lumi-host.js";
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
	if (profile.kind === "body-breakout")
		return openBreakout({ ...options, file, signal, readMask, readPose });
	if (profile.kind === "audio-curtain")
		return openCurtain({ ...options, file, signal, readMask });
	if (profile.kind === "audio-particles")
		return openAudioParticles({
			...options,
			file,
			signal,
			readMask,
			images: assets.pixels,
		});
	if (profile.kind === "portrait-petals")
		return openPetals({
			...options,
			file,
			signal,
			readMask,
			frameRate,
			controller: assets.controller,
			images: assets.pixels,
		});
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
	if (profile.kind === "portrait-doodle")
		return openDoodle({ ...options, file, signal, pixels, readMask });
	if (profile.kind === "portrait-ixus")
		return openIxus({
			...options,
			file,
			signal,
			pixels,
			readMask,
			controller: assets.controller,
		});
	if (profile.kind === "portrait-parsing")
		return openParsing({ ...options, file, signal, pixels });
	if (profile.kind === "motion-echo")
		return openMotionEcho({ ...options, file, signal, pixels });
	applyPortraitAlpha({ profile, pixels });
	const door =
		profile.kind === "portrait-door"
			? doorGraph({ ...options, mask: pixels[0], readFace })
			: undefined;
	const betamax =
		profile.kind === "portrait-betamax"
			? betamaxGraph({ ...options, clip: profile.clips[0] })
			: undefined;
	const flashZoom =
		profile.kind === "portrait-flash-zoom"
			? portraitFlashZoom({ ...options, readMask })
			: undefined;
	const temporal =
		flashZoom ??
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
	const dispersion =
		profile.kind === "portrait-dispersion"
			? portraitDispersion({ ...options, mesh: assets.mesh, readFace })
			: undefined;
	const stroke =
		dispersion ??
		flashZoom ??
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
	const body = trackedPortraitGraph({
		profile,
		frameRate,
		readMask,
		readFace,
		readFocus,
		readPose,
		options,
		assets,
		deformation,
	});
	const video: PortraitFootage | undefined =
		dispersion ??
		(profile.kind === "portrait-glitter-fall"
			? portraitGlitterFall({ ...options, frameRate })
			: undefined) ??
		(profile.kind === "portrait-thunder"
			? portraitThunderGraph({ ...options, readMask, frameRate })
			: undefined) ??
		(profile.kind === "portrait-lightning"
			? portraitLightningGraph({ ...options, frameRate })
			: undefined) ??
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
	const bokeh =
		profile.kind === "portrait-depth" && !profile.requiresMatte
			? portraitBokehGraph(options)
			: undefined;
	const graph =
		bokeh?.graph ??
		(profile.kind === "portrait-relight"
			? portraitRelightGraph(options)
			: undefined) ??
		(profile.kind === "portrait-beam-shake"
			? portraitBeamShake({ ...options, readMask, readFace })
			: undefined) ??
		(profile.kind === "portrait-depth"
			? portraitDepthGraph({ ...options, readMask })
			: undefined) ??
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
	let depth:
		| ReturnType<typeof openDepth | typeof openSegmentStream>
		| undefined;
	try {
		if (profile.kind === "portrait-depth")
			depth = openDepth({ width, height, signal, normalize: !!bokeh });
		if (
			profile.kind === "portrait-light-scan" ||
			profile.kind === "portrait-relight"
		) {
			depth = openSegmentStream({
				width,
				height,
				signal,
				mode:
					profile.kind === "portrait-light-scan"
						? "light-depth"
						: "light-normal",
				flowLibrary: await lightingFlowLibrary(),
			});
		}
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
					...(depth ? [depth.texture] : []),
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
				const depthPlane = await depth?.prepare({ input });
				if (depthPlane && depth && bokeh)
					bokeh.update({
						bytes: depthPlane,
						...depth.texture,
						face: readFocus?.(),
					});
				const clock = temporal
					? [temporal.historyTiming({ ...stamp, change }), Buffer.of(change)]
					: [graph.timing({ ...stamp, time: seconds })];
				const chunks = warped
					? [...clock, Buffer.of(1), warped]
					: plane
						? [...clock, Buffer.of(1), plane.data]
						: clock;
				if (depthPlane) chunks.push(Buffer.of(1), depthPlane);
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
		if (!clips && !skin && !depth) return worker;
		let closing: Promise<void> | undefined;
		return {
			...worker,
			close() {
				closing ??= Promise.all([
					worker.close(),
					depth?.close(),
					clips?.close(),
					skin?.close(),
				]).then(() => {});
				return closing;
			},
		};
	} catch (error) {
		await Promise.all([clips?.close(), skin?.close(), depth?.close()]);
		throw error;
	}
}
