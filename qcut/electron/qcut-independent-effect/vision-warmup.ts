import type { BaseAlignment } from "./effect-landmarks.js";
import { preparePose } from "./effect-pose.js";
import { PORTRAIT_PROFILES } from "./portrait-presets.js";
import {
	requiresBodyCamera,
	faceAlignment,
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

type Sampling = ReturnType<typeof matteOptions>;
type Worker = ReturnType<typeof startSkinWorker>;

function portraitKey(sampling: Sampling) {
	try {
		const files = portraitWorkerFiles(sampling);
		return JSON.stringify([
			sampling.backend,
			sampling.short,
			...files.map((file) => visionFileIdentity({ file })),
		]);
	} catch {
		// A missing runtime must never match a previously loaded model.
		return;
	}
}

interface Reservation {
	key: string;
	worker: Worker;
	timeout?: ReturnType<typeof setTimeout>;
}
let spare: Reservation | undefined;

function discard() {
	if (!spare) return;
	clearTimeout(spare.timeout);
	void spare.worker.dispose().catch(() => {});
	spare = undefined;
}

function reserve({ worker, key }: Reservation) {
	discard();
	worker.setIdle({ idle: true });
	const entry: Reservation = { key, worker };
	spare = entry;
	function expire() {
		if (spare === entry) discard();
	}
	function startIdleTimer() {
		if (spare === entry) entry.timeout = setTimeout(expire, idleMs).unref();
	}
	// The startup deadline already bounds unclaimed, still-loading workers.
	if (worker.initialized) void worker.initialized.then(startIdleTimer, expire);
	else startIdleTimer();
}

function primePortrait() {
	const key = portraitKey(options);
	if (!key) return discard();
	if (spare?.key === key && !spare.worker.failed) return;
	discard();
	reserve({
		key,
		worker: startSkinWorker({ ...options, effectProtocol: true }),
	});
}

// Only an explicit editor catalog request should start workers without a frame.
export async function prepareVision({
	baseAlignment = false,
	face,
	portrait,
}: {
	baseAlignment?: BaseAlignment;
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
		if (baseAlignment === true || baseAlignment === "regions")
			return prepareLandmarks({ baseAlignment });
		const cameraLibrary = await faceCameraLibrary();
		prepareLandmarks({
			cameraLibrary,
			...(baseAlignment ? { baseAlignment } : {}),
		});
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
	const modes = [...faces, ...detectors].map((profile) =>
		faceAlignment({ profile })
	);
	return prepareVision({
		face: modes.length > 0,
		baseAlignment:
			modes.length && modes.every((mode) => mode === modes[0])
				? modes[0]
				: false,
		portrait: faces.some(needsPortrait) || portraits.some(needsPortrait),
	});
}

export function claimPortraitWorker(key = portraitKey(options)) {
	if (!spare) return;
	if (spare.worker.failed || spare.key !== key) {
		discard();
		return;
	}
	const { worker, timeout } = spare;
	spare = undefined;
	clearTimeout(timeout);
	worker.setIdle({ idle: false });
	return worker;
}

export function acquireVisionMask(sampling: Sampling) {
	const portrait = sampling.backend.startsWith("portrait");
	const key = portrait ? portraitKey(sampling) : undefined;
	const worker =
		(key && claimPortraitWorker(key)) ||
		startSkinWorker(
			portrait ? { ...sampling, effectProtocol: true } : sampling
		);

	return {
		render: worker.render,
		async close({ reusable }: { reusable: boolean }) {
			if (!reusable || !key || worker.failed) return worker.dispose();
			try {
				await worker.reset();
			} catch {
				return worker.dispose();
			}
			if (worker.failed) return worker.dispose();
			reserve({ worker, key });
		},
	};
}
