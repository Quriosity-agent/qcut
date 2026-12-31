import { lookProjection } from "./face-look-profile.js";
import { needsMakeupStyles } from "./makeup-style-stream.js";
import { portraitModel } from "../qcut-independent-filter/portrait-model.js";
import { startPortraitFlow } from "./portrait-transfer-stream.js";
import { startHeadBlush } from "./blush-stream.js";
import { startHeadOrbit } from "./orbit-stream.js";
import { startHead } from "./effect-head.js";
import { startEyeMakeup } from "./face-makeup-stream.js";
import { startExpressionSticker } from "./expression-sticker-stream.js";
import { startExpression } from "./expression-stream.js";
import { startFitCamera } from "./face-fit-camera.js";
import { startDenseFace } from "./face-dense-stream.js";
import { startFittedFace } from "./fitting-stream.js";
import type { FollowFace } from "./follow-crop.js";
import {
	cameraSkinBackend,
	cameraSkinLayout,
	usesCameraSkin,
} from "./camera-skin.js";
import { portraitMaskEdge } from "../qcut-independent-filter/portrait-mask-layout.js";
import { stretchTiming } from "./face-stretch.js";
import { glassFinished } from "./portrait-glass.js";
import { alignedBurstCanvas, burstElapsed } from "./face-zoom-burst.js";
import { exposureMotion, panMoving } from "./face-camera-time.js";
import { type AvatarFrame, avatarPaths, startAvatar } from "./avatar-stream.js";
import { openAvatar } from "./avatar-scene.js";
import { avatarAssets } from "./avatar-material.js";
import { cloneAnchor } from "./body-clone.js";
import { visibleShoulders } from "./body-shoulder.js";
import { geometryFinished } from "./body-geometry.js";
import { angelFinished } from "./portrait-angel.js";
import { spiritClock } from "./face-spirit.js";
import { electricFinished } from "./body-electric.js";
import {
	checkProfiles,
	selectedProfiles,
	type EffectSelection,
} from "./availability.js";
import { starFinished } from "./body-mount-motion.js";
import { triggerFinished } from "./body-trigger-motion.js";
import { startPose, posePaths, type BodyPose } from "./effect-pose.js";
import {
	requiresBodyCamera,
	usesPortraitLandmarks,
	sceneProjection,
	faceAlignment,
	requiresBodyPose,
	matteOptions,
	type VisionProfile,
} from "./vision-capture.js";
import { acquireVisionMask } from "./vision-warmup.js";
import { portraitZoomClock } from "./portrait-zoom-motion.js";
import { pairedShakeLandmarks } from "./portrait-shake-subject.js";
import { multiFaceEnabled } from "./multi-face.js";
import {
	landmarkSize,
	landmarkSampler,
	validVisionSize,
} from "./landmark-frame.js";
import { portraitModelAvailable } from "../qcut-independent-filter/scene-mask-source.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { contourScene } from "./liquify-assets.js";
import { landmarkPaths, startLandmarks } from "./effect-landmarks.js";
import {
	availableFaceProps,
	type FacePropSample,
	openFaceProp,
} from "./face-prop.js";
import { FOLLOW_PROFILES } from "./follow-presets.js";
import { openFollowCamera, hasFollowCamera } from "./follow-camera.js";
import {
	focusPaths,
	startFocus,
	startSingleLandmarks,
	startMesh,
	startWarpFill,
	startDetailPose,
} from "./focus-stream.js";
import { AVATAR_PROFILES } from "./avatar-presets.js";
import { FACE_PROP_PROFILES } from "./face-prop-presets.js";
import { LUMI_FACE_PROFILES } from "./lumi-face-presets.js";
import { hasLumiHost } from "./lumi-host.js";
import { openPortrait, portraitMaterial } from "./portrait-material.js";
import { PORTRAIT_PROFILES } from "./portrait-presets.js";
import type { EffectSession } from "./session.js";

// Match filter_portrait.prepare so the shader can compile during the first mask inference.
export function portraitLayout({
	width,
	height,
	short,
	video = false,
}: {
	width: number;
	height: number;
	short: 128 | 192 | 360;
	video?: boolean;
}) {
	const portrait = width < height;
	const small = Math.min(width, height),
		large = Math.max(width, height);
	if (video) {
		const long = 16 * Math.round((18 * large) / small);
		if (!(long >= 288 && long <= 1536))
			throw new RangeError("Unsupported video matte aspect ratio.");
		return {
			mask: portrait
				? { width: 288, height: long }
				: { width: long, height: 288 },
			input: { width, height },
			sample: undefined,
		};
	}
	const fitted = short === 360 || (short === 128 && portrait);
	const edge = Math.min(small, portrait ? 192 : 224);
	const lumi = short === 360;
	const size = fitted
		? landmarkSize({ width: small, height: large, lumi })
		: { width: edge, height: Math.floor((large * edge) / small) };
	const long = portraitMaskEdge({
		small: size.width,
		large: size.height,
		portraitEffect: short !== 192,
	});
	const sample =
		portrait && fitted ? landmarkSampler({ width, height, lumi }) : undefined;
	return {
		mask: portrait
			? { width: 128, height: long }
			: { width: long, height: 128 },
		input: sample ? size : { width, height },
		sample,
	};
}

export async function availableVision(selection: EffectSelection = {}) {
	const portraits = selectedProfiles({
		profiles: PORTRAIT_PROFILES,
		selection,
	});
	const props = selectedProfiles({
		profiles: [...FACE_PROP_PROFILES, ...LUMI_FACE_PROFILES],
		selection,
	});
	const avatars = selectedProfiles({ profiles: AVATAR_PROFILES, selection });
	const follows = selectedProfiles({ profiles: FOLLOW_PROFILES, selection });
	if (
		(!props.length &&
			!portraits.length &&
			!follows.length &&
			!avatars.length) ||
		!(await hasLumiHost())
	)
		return new Set<string>();
	const cameraSkin = portraits.some(usesCameraSkin) && !!cameraSkinBackend();
	const mattes = new Map<string, boolean>();
	const hasMatte = ({ profile }: { profile: VisionProfile }) => {
		if (usesCameraSkin(profile)) return cameraSkin;
		if (!profile.requiresMatte) return true;
		const { backend } = matteOptions({ profile });
		const { name } = portraitModel({ backend });
		const cached = mattes.get(name);
		if (cached !== undefined) return cached;
		const ready = portraitModelAvailable({ backend });
		mattes.set(name, ready);
		return ready;
	};
	const baseFace =
		portraits.some((profile) => faceAlignment({ profile })) &&
		!!landmarkPaths({ baseAlignment: true });
	const haveFace =
		(props.length > 0 ||
			portraits.some(
				(profile) =>
					!faceAlignment({ profile }) && requiresBodyCamera({ profile })
			)) &&
		!!landmarkPaths();
	const body =
		portraits.some((profile) => requiresBodyPose({ profile })) && !!posePaths();
	const enabled: Set<string> = await checkProfiles({
		profiles: portraits,
		selection,
		check: async ({ profile }) => {
			if (
				!hasMatte({ profile }) ||
				(requiresBodyPose({ profile }) && !body) ||
				(faceAlignment({ profile })
					? !baseFace
					: requiresBodyCamera({ profile }) && !haveFace) ||
				(profile.kind === "face-lens" &&
					(profile.layout === "quick-zoom" || profile.layout === "leak") &&
					!focusPaths({ detail: true })) ||
				(profile.kind === "portrait-depth" &&
					!profile.requiresMatte &&
					!focusPaths({ detail: true }))
			)
				return;
			return (await portraitMaterial({ profile, signal: selection.signal }))
				? profile.effectId
				: undefined;
		},
	});
	if (props.length && haveFace) {
		const face = await availableFaceProps(selection);
		for (const profile of props) {
			if (face.has(profile.effectId) && hasMatte({ profile }))
				enabled.add(profile.effectId);
		}
	}
	if (avatars.length && avatarPaths()) {
		const ready = await checkProfiles({
			profiles: avatars,
			selection,
			check: async ({ profile }) =>
				(await avatarAssets({ profile, signal: selection.signal }))
					? profile.effectId
					: undefined,
		});
		for (const id of ready) enabled.add(id);
	}
	if (follows.length) {
		const cameras = await checkProfiles({
			profiles: follows,
			selection,
			check: async ({ profile }) => {
				if (!focusPaths({ detail: profile.layout === "push" })) return;
				return (await hasFollowCamera({ profile, signal: selection.signal }))
					? profile.effectId
					: undefined;
			},
		});
		for (const id of cameras) enabled.add(id);
	}
	return enabled;
}

export function openVisionSession({
	forwardOnly = false,
	cameraLibrary,
	profile,
	width,
	height,
	frameRate,
	values,
	signal,
	initialFrame,
}: {
	profile: VisionProfile;
	forwardOnly?: boolean;
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	initialFrame: "timeline" | "native";
	cameraLibrary?: string;
}): EffectSession {
	signal.throwIfAborted();
	if (!validVisionSize({ width, height }))
		throw new Error("Vision effects require input up to 1080p.");
	const heartShots =
		profile.kind === "face-liquify" && profile.overlay === "heart-shots";
	const zoomCamera = profile.kind === "portrait-zoom";
	const shakeCamera = profile.kind === "portrait-shake";
	const compact =
		shakeCamera ||
		zoomCamera ||
		profile.kind === "portrait-door" ||
		heartShots ||
		(profile.kind === "face-lens" &&
			(profile.layout === "stretch" ||
				profile.layout === "chromatic" ||
				profile.layout === "spin")) ||
		(profile.kind === "face-panel" &&
			(profile.layout === "multicam" ||
				profile.layout === "paper" ||
				profile.layout === "camera-zoom" ||
				profile.layout === "spirit" ||
				profile.layout === "photo")) ||
		profile.kind === "face-projection" ||
		(profile.kind === "face-warp" && !profile.overlay) ||
		(profile.kind === "seek-face" && profile.rig.detector === "compact");
	const trackedPortrait = usesPortraitLandmarks({ profile });
	const landmarksOnly =
		(profile.kind === "face-panel" && profile.layout === "mosaic") ||
		profile.kind === "body-beam" ||
		profile.kind === "face-projection" ||
		profile.kind === "face-lens" ||
		trackedPortrait ||
		(profile.kind === "face-liquify" && !profile.overlay) ||
		(profile.kind === "face-warp" && !profile.overlay) ||
		profile.kind === "face-echo" ||
		profile.kind === "face-caption";
	const zoomBurst =
		forwardOnly &&
		profile.kind === "face-lens" &&
		profile.layout === "quick-zoom" &&
		alignedBurstCanvas({ width, height });
	const track = (() => {
		if (!forwardOnly) return;
		if (profile.kind === "face-mask" && profile.layout === "pan-camera")
			return ({ seconds }: { seconds: number }) =>
				panMoving({ seconds, values });
		if (profile.kind === "face-lens" && profile.layout === "stretch")
			return ({ seconds }: { seconds: number }) =>
				stretchTiming({ seconds, values }).tracking;
	})();
	const finished = (() => {
		if (!forwardOnly) return;
		if (profile.kind === "face-mask" && profile.layout === "glass")
			return ({ seconds }: { seconds: number }) =>
				glassFinished({ seconds, values });
		if (profile.kind === "face-mask" && profile.layout === "zoom-exposure")
			return ({ seconds }: { seconds: number }) =>
				exposureMotion({ seconds, values }).finished;
		if (profile.kind === "face-panel" && profile.layout === "spirit") {
			const speed = values[0] ?? profile.defaultValue;
			return ({ seconds }: { seconds: number }) =>
				spiritClock({ speed, seconds }).shift >= 1;
		}
		if (profile.kind === "body-trigger")
			return triggerFinished({ profile, values });
		if (profile.kind === "body-mount" && profile.layout === "star")
			return starFinished({ profile, values });
		if (profile.kind === "body-geometry")
			return geometryFinished({ profile, values, frameRate });
		if (profile.kind === "portrait-angel")
			return angelFinished({ profile, values, frameRate });
		if (profile.kind === "body-electric")
			return electricFinished({ profile, values, width, height });
	})();
	const tagged =
		(profile.kind === "face-projection" && profile.layout === "planet") ||
		(profile.kind === "lumi-face" && !!profile.warp) ||
		(profile.kind === "face-warp" && profile.overlay?.layout === "weathered");
	const cameraOverlay = requiresBodyCamera({ profile });
	const warpFill =
		profile.kind === "face-warp" && profile.overlay?.layout === "bruise";
	const sameFrame =
		profile.kind === "face-warp" ||
		cameraOverlay ||
		profile.kind === "face-rig" ||
		profile.kind === "face-scene" ||
		profile.kind === "face-panel" ||
		profile.kind === "face-liquify" ||
		landmarksOnly ||
		profile.kind === "lumi-face" ||
		(profile.kind === "seek-face" && profile.rig.detector !== "periodic");
	const captureStart = sameFrame ? "timeline" : initialFrame;
	const lifecycle = new AbortController();
	const options = { width, height, signal: lifecycle.signal, values };
	const sampling = matteOptions({ profile });
	const layout = usesCameraSkin(profile)
		? cameraSkinLayout({ width, height })
		: profile.requiresMatte
			? portraitLayout({
					width,
					height,
					short: sampling.short,
					video: sampling.backend === "portrait-video",
				})
			: undefined;
	let focus: ReturnType<typeof startFocus> | undefined;
	let face:
		| ReturnType<typeof startLandmarks>
		| ReturnType<typeof startMesh>
		| ReturnType<typeof startAvatar>
		| undefined;
	let body: ReturnType<typeof startPose> | undefined;
	try {
		if (
			profile.kind === "face-follow" ||
			(profile.kind === "portrait-depth" && !profile.requiresMatte) ||
			(profile.kind === "face-lens" && profile.layout === "leak")
		)
			focus = startFocus({
				...options,
				detail:
					profile.kind === "portrait-depth" ||
					profile.layout === "push" ||
					profile.layout === "leak",
			});
		else if (profile.kind === "face-lens" && profile.layout === "quick-zoom")
			face = startSingleLandmarks(options);
		else if (profile.kind === "face-scene" && profile.layout === "stars")
			face = startDetailPose({
				...options,
				projection: profile.sceneCamera,
				cameraLibrary,
			});
		else if (profile.kind === "face-avatar")
			face = startAvatar({
				...options,
				cameraLibrary,
				compact: profile.compact,
			});
		else if (profile.kind === "portrait-dispersion")
			face = startMesh({ ...options, crowd: true, cameraLibrary });
		else if (profile.kind === "portrait-transfer")
			face = startPortraitFlow({ ...options, layout: profile.layout });
		else if (profile.kind === "face-blush") face = startHeadBlush(options);
		else if (profile.kind === "face-orbit")
			face = startHeadOrbit({ ...options, cameraLibrary });
		else if (profile.kind === "face-eye-makeup")
			face = startEyeMakeup({ ...options, cameraLibrary, profile });
		else if (profile.kind === "face-skin-print")
			face = startFitCamera({ ...options, cameraLibrary, crowd: true });
		else if (profile.kind === "face-festive")
			face = startExpression({
				...options,
				legacy: true,
				styles: needsMakeupStyles({ profile }),
				projection: profile.projection,
				overlayProjection: profile.overlayProjection,
				cameraLibrary,
			});
		else if (profile.kind === "face-expression-sticker")
			face = startExpressionSticker({ ...options, profile, cameraLibrary });
		else if (profile.kind === "face-expression")
			face = startExpression(options);
		else if (profile.kind === "face-gloss" || profile.kind === "face-look")
			face = startExpression({
				...options,
				projection:
					profile.kind === "face-look"
						? lookProjection({ profile })
						: undefined,
				cameraLibrary,
				styles: needsMakeupStyles({ profile }),
			});
		else if (profile.kind === "face-fit-layers")
			face = startFitCamera({ ...options, cameraLibrary });
		else if (profile.kind === "face-dense")
			face = startDenseFace({ ...options, eyes: profile.layout === "scan" });
		else if (profile.kind === "lumi-face" && (profile.head || profile.frames))
			face = startHead({ ...options, cameraLibrary });
		else if (profile.kind === "face-fit") face = startFittedFace(options);
		else if (profile.kind === "face-eyes")
			face =
				profile.layout === "hearts"
					? startDetailPose({ ...options, projection: "sprite", cameraLibrary })
					: startMesh({
							...options,
							eyes: true,
							projection:
								profile.layout === "flash"
									? "vertical"
									: profile.layout === "laser" || profile.layout === "electric"
										? "sprite"
										: undefined,
							cameraLibrary,
						});
		else if (warpFill) face = startWarpFill(options);
		else if (profile.kind === "face-tint" || profile.kind === "face-mask")
			face = startMesh({
				...options,
				crowd: profile.kind === "face-mask" && profile.projection !== "sprite",
				singleFace:
					profile.kind === "face-mask" &&
					(profile.layout === "elastic-flash" ||
						profile.layout === "zoom-exposure"),
				lumiFill: profile.kind === "face-mask" && profile.lumiFill,
				projection:
					profile.kind === "face-mask"
						? profile.projection
						: profile.layout === "red"
							? "base"
							: undefined,
				cameraLibrary,
			});
		else if (cameraOverlay || profile.family === "face-prop")
			face = startLandmarks({
				baseAlignment: faceAlignment({ profile }),
				...(profile.kind === "face-liquify" && profile.overlay === "wilt"
					? { panelScene: contourScene({ profile }) }
					: {}),
				sceneCamera: sceneProjection({ profile }),
				trackIds: tagged,
				multiFace:
					tagged ||
					profile.kind === "body-beam" ||
					profile.kind === "face-rig" ||
					profile.kind === "face-panel" ||
					profile.kind === "face-projection" ||
					profile.kind === "face-lens" ||
					(trackedPortrait &&
						!zoomCamera &&
						(!shakeCamera || pairedShakeLandmarks({ width, height }))) ||
					profile.kind === "face-liquify" ||
					multiFaceEnabled({ effectId: profile.effectId }),
				landmarksOnly,
				cameraLibrary,
				lumi: sameFrame && !compact,
				continuousDetection: compact,
				width,
				height,
				initialFrame: captureStart,
				signal: lifecycle.signal,
			});
		body = requiresBodyPose({ profile })
			? startPose({
					width,
					height,
					signal: lifecycle.signal,
					sharedInput: !!layout?.sample,
					paired: shakeCamera || profile.kind === "body-beam",
					compact:
						shakeCamera ||
						zoomCamera ||
						profile.kind === "body-breakout" ||
						profile.kind === "body-path" ||
						(profile.kind === "body-trail" && profile.sheet === "neon") ||
						profile.kind === "body-clone" ||
						(profile.kind === "body-shoulder" && profile.layout === "knives"),
				})
			: undefined;
	} catch (error) {
		lifecycle.abort();
		throw error;
	}
	let skeleton: BodyPose | null = null;
	let mask: ReturnType<typeof acquireVisionMask> | undefined;
	let renderer: Promise<EffectSession> | undefined;
	let matte: SkinMaskFrame | undefined;
	let avatar: AvatarFrame | null = null;
	let trackedBox: FollowFace | undefined;
	const autoFocus = profile.kind === "portrait-depth" && !profile.requiresMatte;
	let focused = false;
	let sample: FacePropSample | null = null;
	let pending = false;
	let denseActivated = false;
	let closing: Promise<void> | undefined;
	function readMask() {
		if (!matte) throw new Error("A portrait matte is required.");
		return matte;
	}
	function close() {
		if (!closing) {
			signal.removeEventListener("abort", abort);
			const reusable = !pending && !lifecycle.signal.aborted && !signal.aborted;
			const finishedFace = face?.close();
			const finishedFocus = focus?.close();
			const finishedBody = body?.close();
			lifecycle.abort();
			closing = Promise.all([
				renderer?.then(
					(scene) => scene.close(),
					() => {}
				),
				finishedFocus,
				finishedFace,
				finishedBody,
				mask?.close({ reusable }),
			]).then(() => {});
		}
		return closing;
	}
	function abort() {
		lifecycle.abort();
		void close().catch(() => {});
	}
	signal.addEventListener("abort", abort, { once: true });
	function rendererForFrame() {
		renderer ??= setup();
		return renderer;
	}
	async function setup() {
		lifecycle.signal.throwIfAborted();
		if (profile.kind === "face-follow") {
			if (!focus) throw new Error("Focus tracker unavailable.");
			return openFollowCamera({ ...options, profile, readFaces: focus.read });
		}
		if (profile.kind === "face-avatar")
			return openAvatar({ ...options, profile, readAvatar: () => avatar });
		if (profile.family === "face-prop")
			return openFaceProp({
				frameRate,
				...options,
				initialFrame: captureStart,
				effectId: profile.effectId,
				matteWidth: layout?.mask.width,
				matteHeight: layout?.mask.height,
				faceAbsent: () => !sample,
				readFace: async () => sample,
			});

		return openPortrait({
			...options,
			frameRate,
			profile,
			first: layout?.mask,
			readMask,
			readPose: () => skeleton,
			readFocus: () => trackedBox,
			readFace: () => sample,
		});
	}
	return {
		close,
		async draw(frame) {
			if (closing || pending)
				throw new Error("Vision session is closed or busy.");
			if (
				!(frame.input instanceof Uint8Array) ||
				frame.input.length !== width * height * 4
			)
				throw new Error("Invalid vision frame.");
			lifecycle.signal.throwIfAborted();
			if (finished?.(frame)) return frame.input;
			pending = true;
			try {
				// At rest only the crop reads pixels. Preserve its two resampling passes.
				if (
					zoomBurst &&
					matte &&
					burstElapsed({ seconds: frame.seconds, values }) >= 1
				) {
					const scene = await rendererForFrame();
					return await scene.draw(frame);
				}
				if (profile.requiresMatte) {
					mask ??= acquireVisionMask(sampling);
				}
				const pixels = layout?.sample?.(frame) ?? frame.input;
				// A cold seek still needs one anchor. The foreground matte stays live.
				const heldZoom =
					forwardOnly &&
					zoomCamera &&
					matte !== undefined &&
					!portraitZoomClock({ seconds: frame.seconds, values }).tracking;
				const captureFace = !heldZoom && (!track || track(frame));
				const [pose, result, scene, bodyPose, boxes] = await Promise.all([
					captureFace ? face?.read(frame) : undefined,
					layout &&
						mask?.render({
							...layout.input,
							rgba: pixels,
						}),
					rendererForFrame(),
					heldZoom ? undefined : body?.read({ input: pixels }),
					profile.kind === "face-follow" || focused
						? undefined
						: focus?.read(frame),
				]);
				lifecycle.signal.throwIfAborted();
				if (
					layout &&
					(result?.width !== layout.mask.width ||
						result.height !== layout.mask.height)
				)
					throw new Error("Unexpected portrait mask dimensions.");
				matte = result;
				skeleton = bodyPose ?? null;
				trackedBox = boxes?.[0];
				if (autoFocus && boxes) {
					focused = true;
					for (const box of boxes) {
						if (
							!trackedBox ||
							box.width * box.height > trackedBox.width * trackedBox.height
						)
							trackedBox = box;
					}
				}
				if (pose && "expressions" in pose) avatar = pose;
				else {
					avatar = null;
					sample = pose ? { ...pose, matte: matte?.bytes } : null;
				}
				// Glitch background uniforms are first published on acquisition and persist through loss.
				if (profile.kind === "face-dense") {
					denseActivated ||= !!sample;
					if (!sample && (profile.layout === "scan" || !denseActivated))
						return frame.input;
				}
				// Cards seek by absolute time and only advance tilt on successful detections.
				if (profile.kind === "face-card" && !sample) return frame.input;
				if (profile.kind === "body-clone" && !cloneAnchor({ pose: skeleton }))
					return frame.input;
				if (
					profile.kind === "body-shoulder" &&
					!visibleShoulders({ pose: skeleton })
				)
					return frame.input;
				if (
					!sample &&
					((profile.kind === "lumi-face" && profile.material?.backdrop) ||
						((profile.kind === "face-panel" || profile.kind === "face-mask") &&
							profile.requiresMatte))
				)
					sample = { points: [], matte: matte?.bytes };
				return await scene.draw(frame);
			} catch (error) {
				lifecycle.abort();
				await close();
				throw error;
			} finally {
				pending = false;
			}
		},
	};
}
