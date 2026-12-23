import { independentEffectProfile } from "./profiles.js";
import type {
	IndependentEffectFrameRequest,
	JianyingEffectRuntimeStatus,
} from "../jianying-effect/jianying-effect-contract.js";
import { discoverIndependentEffects } from "./vignette-asset.js";
import {
	type EffectSession,
	openEffectSession,
	type EffectSessionSettings,
} from "./session.js";

export async function independentEditorStatus(): Promise<JianyingEffectRuntimeStatus> {
	const { effects: allEffects, categories } =
		await discoverIndependentEffects();
	// Temporal feedback needs an uninterrupted history from the start of the clip.
	const effects = allEffects.filter(
		(item) => independentEffectProfile(item).family !== "temporal"
	);
	const availableCount = effects.filter((effect) => effect.supported).length;
	return {
		state: "ready",
		platform: process.platform,
		bridgeReady: false,
		availableCount,
		effects,
		categories,
		message: `QCut 独立渲染 · ${availableCount} 款可用`,
	};
}

export function independentDefinition({
	effectId,
	packageHash,
}: {
	effectId: string;
	packageHash?: string;
}) {
	const match = /^jy-effect-(\d{1,32})$/.exec(effectId);
	if (!match || !packageHash || !/^[0-9a-f]{32}$/.test(packageHash))
		throw new Error("Invalid independent effect or package revision.");
	return { effectId: match[1], packageHash };
}

const MAX_SESSIONS = 3;
const MAX_LAYERS = 32;
const SESSION_IDLE_MS = 10_000;

function validateFrame({
	request,
}: {
	request: IndependentEffectFrameRequest;
}) {
	const { width, height, rgba, frameRate, effects } = request;
	if (
		![width, height].every(
			(n) => Number.isInteger(n) && n >= 1 && n <= 16384
		) ||
		width * height > 4096 ** 2 ||
		!(rgba instanceof Uint8Array) ||
		rgba.byteLength !== width * height * 4 ||
		!Number.isFinite(frameRate) ||
		frameRate <= 0 ||
		frameRate > 240 ||
		!Array.isArray(effects) ||
		!effects.length ||
		effects.length > MAX_LAYERS
	)
		throw new Error("Invalid independent editor frame.");
	for (const {
		effectId,
		packageHash,
		frame,
		durationSeconds,
		adjustValues = [],
	} of effects) {
		independentDefinition({ effectId, packageHash });
		if (
			!Number.isSafeInteger(frame) ||
			frame < 0 ||
			!Number.isFinite(durationSeconds) ||
			durationSeconds <= 0 ||
			durationSeconds > 86400 ||
			frame >= Math.round(frameRate * durationSeconds) ||
			!Array.isArray(adjustValues) ||
			adjustValues.length > 16 ||
			adjustValues.some(
				({ key, value }) =>
					typeof key !== "string" || key.length > 128 || !Number.isFinite(value)
			)
		)
			throw new Error(
				"Invalid independent editor effect window or adjustments."
			);
	}
}

// One queue per renderer. A seek and an export must never advance a decoder concurrently.
export function createEditorEffectRenderer() {
	const sessions = new Map<string, EffectSession>();
	const controller = new AbortController();
	let queued = 0;
	let tail: Promise<unknown> = Promise.resolve();
	let idle: ReturnType<typeof setTimeout> | undefined;
	const clear = async () => {
		const entries = Array.from(sessions.values());
		sessions.clear();
		await Promise.allSettled(entries.map((session) => session.close()));
	};
	const getSession = async ({
		settings,
	}: {
		settings: EffectSessionSettings;
	}) => {
		const key = JSON.stringify(settings);
		const cached = sessions.get(key);
		if (cached) {
			sessions.delete(key);
			sessions.set(key, cached);
			return cached;
		}
		if (sessions.size >= MAX_SESSIONS) {
			const oldest = sessions.entries().next().value;
			if (oldest) {
				sessions.delete(oldest[0]);
				await oldest[1].close();
			}
		}
		const session = await openEffectSession({
			settings,
			signal: controller.signal,
		});
		sessions.set(key, session);
		return session;
	};
	const render = async ({
		request,
	}: {
		request: IndependentEffectFrameRequest;
	}) => {
		clearTimeout(idle);
		const { width, height, frameRate, rgba, effects } = request;
		try {
			const result = await effects.reduce<Promise<Uint8Array>>(
				async (pending, item) => {
					const input = await pending;
					controller.signal.throwIfAborted();
					const definition = independentDefinition(item);
					if (independentEffectProfile(definition).family === "temporal")
						throw new Error("This effect requires sequential CLI rendering.");
					const settings = {
						definition,
						width,
						height,
						frameRate,
						adjustValues: item.adjustValues,
					};
					const session = await getSession({ settings });
					return session.draw({
						input,
						seconds: item.frame / frameRate,
						duration: item.durationSeconds,
					});
				},
				Promise.resolve(rgba)
			);
			controller.signal.throwIfAborted();
			return result;
		} catch (error) {
			await clear();
			throw error;
		} finally {
			if (!controller.signal.aborted)
				idle = setTimeout(() => {
					void clear();
				}, SESSION_IDLE_MS);
		}
	};
	return {
		frame({ request }: { request: IndependentEffectFrameRequest }) {
			validateFrame({ request });
			controller.signal.throwIfAborted();
			if (queued >= 4) throw new Error("Independent effect queue is full.");
			queued++;
			const pending = tail
				.then(() => render({ request }))
				.finally(() => {
					queued--;
				});
			tail = pending.catch(() => {});
			return pending;
		},
		async dispose() {
			clearTimeout(idle);
			controller.abort();
			await tail;
			await clear();
		},
	};
}
