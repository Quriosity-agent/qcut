import { claimPortraitWorker } from "./vision-warmup.js";
import { multiFaceEnabled } from "./multi-face.js";
import { landmarkSize, landmarkSampler } from "./landmark-frame.js";
import { startSkinWorker } from "../qcut-independent-filter/independent-skin-mask.js";
import { portraitModelAvailable } from "../qcut-independent-filter/scene-mask-source.js";
import type { SkinMaskFrame } from "../qcut-independent-filter/skin-mask-source.js";
import { landmarkPaths, startLandmarks } from "./effect-landmarks.js";
import {
	availableFaceProps,
	type FacePropSample,
	openFaceProp,
} from "./face-prop.js";
import { FACE_PROP_PROFILES } from "./face-prop-presets.js";
import { LUMI_FACE_PROFILES } from "./lumi-face-presets.js";
import { hasLumiHost } from "./lumi-host.js";
import { openPortrait, portraitMaterial } from "./portrait-material.js";
import { PORTRAIT_PROFILES } from "./portrait-presets.js";
import type { EffectSession } from "./session.js";

type VisionProfile =
	| (typeof LUMI_FACE_PROFILES)[number]
	| (typeof FACE_PROP_PROFILES)[number]
	| (typeof PORTRAIT_PROFILES)[number];

function matteOptions({ profile }: { profile: VisionProfile }) {
	if (
		profile.kind === "lumi-face" ||
		profile.kind === "portrait-lumi" ||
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
		case "rgb-outline":
		case "backdrop-trail":
		case "portrait-overlay":
		case "sound-wave":
			return { backend: "portrait-effect", short: 360 } as const;
		default:
			return { backend: "portrait", short: 128 } as const;
	}
}

// Match filter_portrait.prepare so the shader can compile during the first mask inference.
export function portraitLayout({
	width,
	height,
	short,
}: {
	width: number;
	height: number;
	short: 128 | 192 | 360;
}) {
	const portrait = width < height;
	const small = Math.min(width, height),
		large = Math.max(width, height);
	const fitted = short === 360 || (short === 128 && portrait);
	const edge = Math.min(small, portrait ? 192 : 224);
	const lumi = short === 360;
	const size = fitted
		? landmarkSize({ width: small, height: large, lumi })
		: { width: edge, height: Math.floor((large * edge) / small) };
	const long = Math.min(
		256,
		16 * Math.round(Math.floor((128 * size.height) / size.width) / 16)
	);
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

export async function availableVision() {
	const enabled = new Set<string>();
	if (!(await hasLumiHost())) return enabled;
	const matte = portraitModelAvailable();
	const [face, portraits] = await Promise.all([
		landmarkPaths() ? availableFaceProps() : new Set<string>(),
		Promise.all(
			PORTRAIT_PROFILES.map(
				async (profile) => matte && (await portraitMaterial({ profile }))
			)
		),
	]);
	for (const profile of [...FACE_PROP_PROFILES, ...LUMI_FACE_PROFILES]) {
		if (face.has(profile.effectId) && (!profile.requiresMatte || matte))
			enabled.add(profile.effectId);
	}
	for (const [i, profile] of PORTRAIT_PROFILES.entries())
		if (portraits[i]) enabled.add(profile.effectId);
	return enabled;
}

export function openVisionSession({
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
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	signal: AbortSignal;
	initialFrame: "timeline" | "native";
	cameraLibrary?: string;
}): EffectSession {
	signal.throwIfAborted();
	if (
		![width, height].every((v) => Number.isInteger(v) && v >= 1 && v <= 4096) ||
		width * height > 1920 * 1080
	)
		throw new Error("Vision effects require input up to 1080p.");
	const compact =
		profile.kind === "seek-face" && profile.rig.detector === "compact";
	const sameFrame =
		profile.kind === "lumi-face" ||
		profile.kind === "seek-face" ||
		profile.kind === "face-echo";
	const captureStart = sameFrame ? "timeline" : initialFrame;
	const lifecycle = new AbortController();
	const options = { width, height, signal: lifecycle.signal, values };
	const sampling = matteOptions({ profile });
	const layout = profile.requiresMatte
		? portraitLayout({ width, height, short: sampling.short })
		: undefined;
	const face =
		profile.family === "face-prop"
			? startLandmarks({
					multiFace: multiFaceEnabled({ effectId: profile.effectId }),
					landmarksOnly: profile.kind === "face-echo",
					cameraLibrary,
					lumi: sameFrame && !compact,
					continuousDetection: compact,
					width,
					height,
					initialFrame: captureStart,
					signal: lifecycle.signal,
				})
			: undefined;
	let mask: ReturnType<typeof startSkinWorker> | undefined;
	let renderer: Promise<EffectSession> | undefined;
	let matte: SkinMaskFrame | undefined;
	let sample: FacePropSample | null = null;
	let pending = false;
	let closing: Promise<void> | undefined;
	function readMask() {
		if (!matte) throw new Error("A portrait matte is required.");
		return matte;
	}
	function close() {
		if (!closing) {
			signal.removeEventListener("abort", abort);
			const finishedFace = face?.close();
			lifecycle.abort();
			closing = Promise.all([
				renderer?.then(
					(scene) => scene.close(),
					() => {}
				),
				finishedFace,
				mask?.dispose(),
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
		if (!layout) throw new Error("Missing portrait layout.");
		return openPortrait({
			...options,
			frameRate,
			profile,
			first: layout.mask,
			readMask,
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
			pending = true;
			try {
				if (profile.requiresMatte) {
					mask ??=
						(sampling.backend === "portrait-effect"
							? claimPortraitWorker()
							: undefined) ?? startSkinWorker(sampling);
				}
				const [pose, result, scene] = await Promise.all([
					face?.read(frame),
					layout &&
						mask?.render({
							...layout.input,
							rgba: layout.sample?.(frame) ?? frame.input,
						}),
					rendererForFrame(),
				]);
				lifecycle.signal.throwIfAborted();
				if (
					layout &&
					(result?.width !== layout.mask.width ||
						result.height !== layout.mask.height)
				)
					throw new Error("Unexpected portrait mask dimensions.");
				matte = result;
				sample = pose ? { ...pose, matte: matte?.bytes } : null;
				if (
					!sample &&
					profile.kind === "lumi-face" &&
					profile.material?.backdrop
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
