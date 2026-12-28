import type { BaseAlignment } from "./effect-landmarks.js";
import { cameraSkinOptions, usesCameraSkin } from "./camera-skin.js";
import type { AvatarProfile } from "./avatar-material.js";
import type { FACE_PROP_PROFILES } from "./face-prop-presets.js";
import type { LUMI_FACE_PROFILES } from "./lumi-face-presets.js";
import type { PORTRAIT_PROFILES } from "./portrait-presets.js";
import type { FollowProfile } from "./follow-presets.js";
export type VisionProfile =
	| AvatarProfile
	| FollowProfile
	| (typeof LUMI_FACE_PROFILES)[number]
	| (typeof FACE_PROP_PROFILES)[number]
	| (typeof PORTRAIT_PROFILES)[number];

export function requiresBodyPose({ profile }: { profile: VisionProfile }) {
	return (
		((profile.kind === "body-mount" ||
			profile.kind === "body-emitter" ||
			profile.kind === "body-scene") &&
			profile.needsPose) ||
		profile.kind === "portrait-shake" ||
		profile.kind === "portrait-zoom" ||
		profile.kind === "portrait-scan" ||
		profile.kind === "body-geometry" ||
		profile.kind === "body-breakout" ||
		profile.kind === "body-path" ||
		profile.kind === "body-trail" ||
		profile.kind === "body-electric" ||
		profile.kind === "body-wave" ||
		profile.kind === "body-shoulder" ||
		profile.kind === "body-clone" ||
		profile.kind === "body-pair" ||
		profile.kind === "body-beam" ||
		profile.kind === "body-title" ||
		profile.kind === "body-tech" ||
		profile.kind === "body-anchor" ||
		(profile.kind === "body-trigger" && profile.needsPose)
	);
}

export function faceAlignment({
	profile,
}: {
	profile: VisionProfile;
}): BaseAlignment {
	if (profile.kind === "face-liquify" && profile.overlay === "wilt")
		return "projected";
	if (profile.kind === "face-panel") {
		if (profile.layout === "mosaic") return "regions";
		if (profile.layout === "blur-bar" || profile.layout === "laughter")
			return "projected";
	}
	return profile.kind === "face-lens" && profile.layout === "spin";
}

export function sceneProjection({
	profile,
}: {
	profile: VisionProfile;
}): "portrait" | "sprite" | "vertical" | undefined {
	if (profile.kind === "face-rig")
		return profile.sceneCamera === "base" ? undefined : profile.sceneCamera;
	if (profile.kind === "face-scene") return profile.sceneCamera;
	if (profile.kind === "face-liquify") {
		if (profile.overlay === "heart-shots") return "vertical";
		if (profile.overlay === "wilt") return "portrait";
		if (profile.overlay === "drops") return "sprite";
	}
	if (
		(profile.kind === "face-panel" && profile.layout === "negative") ||
		profile.kind === "portrait-billboard"
	)
		return "sprite";
	return undefined;
}

export function usesPortraitLandmarks({ profile }: { profile: VisionProfile }) {
	return (
		(profile.kind === "portrait-eraser" && profile.layout === "paper") ||
		profile.kind === "portrait-bokeh" ||
		profile.kind === "portrait-shake" ||
		profile.kind === "portrait-zoom" ||
		profile.kind === "portrait-door" ||
		profile.kind === "portrait-beam-shake" ||
		profile.kind === "portrait-echo-trail" ||
		profile.kind === "face-card" ||
		(profile.kind === "portrait-lumi" && profile.layout === "hearts")
	);
}

export function requiresBodyCamera({ profile }: { profile: VisionProfile }) {
	if (
		profile.kind === "face-projection" ||
		usesPortraitLandmarks({ profile }) ||
		profile.kind === "portrait-dispersion" ||
		profile.kind === "portrait-hair" ||
		profile.kind === "portrait-billboard" ||
		profile.kind === "body-beam"
	)
		return true;
	if (profile.kind === "portrait-angel" || profile.kind === "face-lens")
		return true;
	return (
		profile.kind === "body-geometry" ||
		(profile.kind === "body-anchor" && profile.layout === "heart") ||
		((profile.kind === "body-wave" || profile.kind === "body-mount") &&
			profile.needsFace)
	);
}

export function matteOptions({ profile }: { profile: VisionProfile }) {
	if (usesCameraSkin(profile)) return cameraSkinOptions();
	if (
		profile.kind === "portrait-ixus" ||
		profile.kind === "portrait-glitter-fall"
	)
		return { backend: "portrait-relight", short: 128 } as const;
	if (profile.kind === "body-breakout")
		return { backend: "portrait-v16", short: 128 } as const;
	if (
		profile.kind === "portrait-thunder" ||
		profile.kind === "audio-curtain" ||
		profile.kind === "portrait-petals" ||
		profile.kind === "portrait-shadow" ||
		profile.kind === "portrait-liquid" ||
		profile.kind === "portrait-liquid-glitch" ||
		profile.kind === "portrait-flow" ||
		profile.kind === "portrait-vortex"
	)
		return { backend: "portrait-region", short: 128 } as const;
	if (profile.kind === "portrait-doodle" || profile.kind === "portrait-dust")
		return { backend: "portrait-effect-region", short: 360 } as const;
	if (profile.kind === "portrait-rays")
		return { backend: "portrait-video", short: 360 } as const;
	if (profile.kind === "face-projection" && profile.layout === "planet")
		return { backend: "portrait-binary", short: 128 } as const;
	if (
		(profile.kind === "portrait-lumi" && profile.layout === "coins") ||
		(profile.kind === "face-panel" && profile.layout === "spirit") ||
		(profile.kind === "seek-face" && profile.rig.detector === "periodic")
	)
		return { backend: "portrait", short: 128 } as const;
	if (
		(profile.kind === "portrait-camera" && profile.layout !== "slide") ||
		(profile.kind === "face-lens" && profile.layout === "quick-zoom") ||
		profile.kind === "lumi-face" ||
		(profile.kind === "portrait-stroke" && profile.short === 360) ||
		(profile.kind === "portrait-pass" && profile.short === 360) ||
		(profile.kind === "portrait-split" && profile.short === 360) ||
		(profile.kind === "portrait-pulse" && profile.short === 360) ||
		profile.kind === "portrait-lumi" ||
		profile.kind === "portrait-strobe" ||
		profile.kind === "portrait-hair" ||
		profile.kind === "portrait-dispersion" ||
		profile.kind === "portrait-disturbance" ||
		profile.kind === "portrait-eraser" ||
		profile.kind === "portrait-collage" ||
		profile.kind === "portrait-echo-trail" ||
		(profile.kind === "portrait-surface" && profile.layout === "halo") ||
		profile.kind === "face-mask" ||
		(profile.kind === "face-panel" &&
			(profile.layout === "focus-plate" ||
				profile.layout === "stone" ||
				profile.layout === "laughter")) ||
		profile.kind === "face-caption" ||
		(profile.kind === "portrait-clone" && profile.short === 360) ||
		profile.kind === "seek-face"
	)
		return { backend: "portrait-effect", short: 360 } as const;
	if (profile.family === "face-prop")
		return { backend: "portrait", short: 192 } as const;
	if (
		(profile.kind === "portrait-sequence" && profile.layout === "confetti") ||
		(profile.kind === "portrait-layer" &&
			(profile.layout === "flash" ||
				profile.layout === "spin" ||
				profile.layout === "rock"))
	)
		return { backend: "portrait-effect", short: 360 } as const;
	switch (profile.kind) {
		case "body-wave":
		case "portrait-sweep":
		case "body-electric":
		case "portrait-neon":
		case "body-geometry":
		case "portrait-arc":
		case "portrait-scan":
		case "portrait-billboard":
		case "portrait-angel":
		case "body-mount":
		case "body-shoulder":
		case "body-pair":
		case "body-emitter":
		case "body-scene":
		case "body-title":
		case "body-tech":
		case "body-trigger":
		case "body-anchor":
		case "rgb-outline":
		case "backdrop-trail":
		case "portrait-overlay":
		case "sound-wave":
			return { backend: "portrait-effect", short: 360 } as const;
		default:
			return { backend: "portrait", short: 128 } as const;
	}
}
