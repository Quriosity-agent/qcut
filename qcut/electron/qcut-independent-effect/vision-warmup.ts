import { preparePose } from "./effect-pose.js";
import { PORTRAIT_PROFILES } from "./portrait-presets.js";
import {
	requiresBodyCamera,
	usesBaseAlignment,
	requiresBodyPose,
	matteOptions,
	type VisionProfile,
} from "./vision-capture.js";
import { FACE_PROP_PROFILES } from "./face-prop-presets.js";
import { LUMI_FACE_PROFILES } from "./lumi-face-presets.js";
import {
	portraitWorkerFiles,
	startSkinWorker,
} from "../qcut-independent-filter/independent-skin-mask.js";
import { prepareLandmarks, visionFileIdentity } from "./effect-landmarks.js";
import { faceCameraLibrary } from "./lumi-host.js";

const options = { backend: "portrait-effect", short: 360 } as const;
const idleMs = 10_000;

function portraitKey() {
	return JSON.stringify(
		portraitWorkerFiles().map((file) => visionFileIdentity({ file }))
	);
}

let spare:
	| {
			key: string;
			worker: ReturnType<typeof startSkinWorker>;
			timeout: ReturnType<typeof setTimeout>;
	  }
	| undefined;

function discard() {
	if (!spare) return;
	clearTimeout(spare.timeout);
	void spare.worker.dispose().catch(() => {});
	spare = undefined;
}

function primePortrait() {
	const key = portraitKey();
	if (spare?.key === key && !spare.worker.failed) return;
	discard();
	const worker = startSkinWorker(options);
	worker.setIdle({ idle: true });
	spare = { key, worker, timeout: setTimeout(discard, idleMs).unref() };
}

// Only an explicit editor catalog request should start workers without a frame.
export async function prepareVision({
	baseAlignment = false,
	face,
	portrait,
}: {
	baseAlignment?: boolean;
	face: boolean;
	portrait: boolean;
}) {
	if (portrait) {
		try {
			primePortrait();
		} catch {
			discard();
		}
	}
	if (face) {
		if (baseAlignment) return prepareLandmarks({ baseAlignment: true });
		const cameraLibrary = await faceCameraLibrary();
		prepareLandmarks({ cameraLibrary });
	}
}

export function prepareCatalogVision({
	available,
}: {
	available: ReadonlySet<string>;
}) {
	const portraits = PORTRAIT_PROFILES.filter(({ effectId }) =>
		available.has(effectId)
	);
	if (portraits.some((profile) => requiresBodyPose({ profile }))) preparePose();
	const faces = [...FACE_PROP_PROFILES, ...LUMI_FACE_PROFILES].filter(
		({ effectId }) => available.has(effectId)
	);
	function needsPortrait(profile: VisionProfile) {
		return (
			profile.requiresMatte &&
			matteOptions({ profile }).backend === options.backend
		);
	}
	const detectors = portraits.filter((profile) =>
		requiresBodyCamera({ profile })
	);
	return prepareVision({
		face: faces.length > 0 || detectors.length > 0,
		baseAlignment:
			faces.length === 0 &&
			detectors.length > 0 &&
			detectors.every((profile) => usesBaseAlignment({ profile })),
		portrait: faces.some(needsPortrait) || portraits.some(needsPortrait),
	});
}

export function claimPortraitWorker() {
	if (!spare) return;
	let key: string;
	try {
		key = portraitKey();
	} catch {
		discard();
		return;
	}
	if (spare.worker.failed || spare.key !== key) {
		discard();
		return;
	}
	const { worker, timeout } = spare;
	spare = undefined;
	clearTimeout(timeout);
	// A reserved process has never seen a frame. Never share or return used matte history.
	worker.setIdle({ idle: false });
	return worker;
}
