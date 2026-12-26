import { requiresBodyCamera } from "./vision-capture.js";
import { openVisionSession } from "./vision-session.js";
import { openMultiSession } from "./multi-input-session.js";
import { openSignalSession } from "./signal-material.js";
import { faceCameraLibrary, hasLumiHost } from "./lumi-host.js";
import { openSeekSession } from "./seek-material.js";
import { cameraWorkerKind, openCameraSession } from "./camera-session.js";
import { openLumiSession } from "./lumi-session.js";
import { prepareSequence } from "./sequence-stream.js";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { decodeColorRamp } from "./color-asset.js";
import { decodeVignette } from "./vignette-asset.js";
import {
	createIndependentEffectFrame,
	resolveEffectSettings,
} from "./frame.js";
import { preparePlate } from "./plate-stream.js";

export type EffectSessionSettings = Parameters<
	typeof resolveEffectSettings
>[0] & { frameRate: number };
interface SessionFrame {
	spectrum?: Float32Array;
	slots?: readonly Uint8Array[];
	input: Uint8Array;
	seconds: number;
	duration: number;
}
export interface EffectSession {
	draw: (frame: SessionFrame) => Uint8Array | Promise<Uint8Array>;
	close: () => Promise<void>;
}

interface SceneStart {
	initialFrame?: "native" | "timeline";
}
export function startSceneClock({
	session,
	initialFrame = "native",
}: SceneStart & { session: EffectSession }): EffectSession {
	if (initialFrame === "timeline") return session;
	let first = true;
	return {
		close: () => session.close(),
		draw: (frame) => {
			const atOrigin =
				first && Number.isFinite(frame.seconds) && frame.seconds > 0;
			first = false;
			return session.draw(atOrigin ? { ...frame, seconds: 0 } : frame);
		},
	};
}

export async function openEffectSession({
	forwardOnly = false,
	initialFrame = "native",
	settings,
	signal,
}: SceneStart & {
	settings: EffectSessionSettings;
	forwardOnly?: boolean;
	signal: AbortSignal;
}): Promise<EffectSession> {
	signal.throwIfAborted();
	const { width, height, frameRate } = settings;
	const { profile, value, secondaryValue, values } =
		resolveEffectSettings(settings);
	if (profile.family === "face-prop" || profile.family === "portrait-effect")
		return openVisionSession({
			forwardOnly,
			cameraLibrary:
				(profile.family === "face-prop" && profile.kind !== "face-follow") ||
				requiresBodyCamera({ profile })
					? await faceCameraLibrary()
					: undefined,
			profile,
			width,
			height,
			frameRate,
			values,
			signal,
			initialFrame,
		});
	if (profile.family === "template")
		return openMultiSession({ profile, width, height, signal, ratio: value });
	const cameraKind = cameraWorkerKind({ profile });
	if (cameraKind) {
		const camera = await openCameraSession({
			width,
			height,
			kind: cameraKind,
			values,
			signal,
		});
		if (camera) return camera;
	}
	if (
		process.platform === "darwin" &&
		profile.family === "signal" &&
		(await hasLumiHost())
	)
		return openSignalSession({
			kind: profile.kind,
			width,
			height,
			values,
			signal,
		});
	if (profile.family === "seek") {
		const session = await openSeekSession({
			profile,
			width,
			height,
			frameRate,
			values,
			signal,
		});
		// JSSys renders its setup state once, even if the first input is a seek.
		const nativeStart = profile.stages?.some((pin) =>
			pin.file.endsWith("/js/JSSys.js")
		);
		return nativeStart ? startSceneClock({ session, initialFrame }) : session;
	}
	if (profile.family === "lumi" || profile.family === "magnifier")
		return openLumiSession({
			profile,
			width,
			height,
			speed: value ?? profile.defaultValue,
			values,
			signal,
		});
	if (profile.family === "sequence") {
		const draw = await prepareSequence({
			thirdValue: values[2],
			frameRate,
			profile,
			width,
			height,
			value,
			secondaryValue,
			signal,
		});
		return { draw, close: () => Promise.resolve() };
	}
	if (profile.family === "plate") {
		const directory = await mkdtemp(path.join(os.tmpdir(), "qcut-plate-"));
		const controller = new AbortController();
		const active = AbortSignal.any([controller.signal, signal]);
		let completion: Promise<void> | undefined;
		const close = async () => {
			controller.abort();
			await completion;
			await rm(directory, { recursive: true, force: true, maxRetries: 3 });
		};
		try {
			const options = {
				profile,
				width,
				height,
				frameRate,
				value,
				secondaryValue,
				values,
				directory,
				signal: active,
			};
			const open = await preparePlate(options);
			const texture = open({ active });
			completion = texture.completion;
			return { draw: texture.draw, close };
		} catch (error) {
			await close();
			throw error;
		}
	}
	const vignette =
		profile.kind === "vignette"
			? await decodeVignette({ width, height, signal })
			: undefined;
	const ramp =
		profile.family === "color" && profile.kind !== "chromatic-offset"
			? await decodeColorRamp({
					profile: { ...profile, kind: profile.kind },
					signal,
				})
			: undefined;
	const draw = createIndependentEffectFrame({ ...settings, vignette, ramp });
	return { draw, close: () => Promise.resolve() };
}
