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

const MAX_SESSIONS = 4;
// Bound the RGBA frames retained by plate sessions independently of the process limit.
const MAX_SESSION_FRAME_BYTES = 128 * 1024 * 1024;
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

function planLayers({
	request,
	sessions,
}: {
	request: IndependentEffectFrameRequest;
	sessions: ReadonlyMap<string, EffectSession>;
}) {
	const { width, height, frameRate, effects, rgba } = request;
	const priorities = new Map<string, number>();
	const layers = effects.map((item) => {
		const definition = independentDefinition(item);
		const { family } = independentEffectProfile(definition);
		if (family === "temporal")
			throw new Error("This effect requires sequential CLI rendering.");
		const settings: EffectSessionSettings = {
			definition,
			width,
			height,
			frameRate,
			adjustValues: item.adjustValues,
		};
		const key = JSON.stringify(settings);
		const startsProcess = family === "plate" || family === "lumi";
		const cost = startsProcess ? 4 : family === "sequence" ? 2 : 0;
		priorities.set(key, cost + Number(sessions.has(key)));
		return {
			key,
			settings,
			seconds: item.frame / frameRate,
			duration: item.durationSeconds,
		};
	});
	const limit = Math.min(
		MAX_SESSIONS,
		Math.floor(MAX_SESSION_FRAME_BYTES / rgba.byteLength)
	);
	// Keep a slot for one transient layer instead of evicting a cached decoder on every miss.
	const count = priorities.size > limit ? limit - 1 : priorities.size;
	const retained = new Set(
		[...priorities]
			.sort((a, b) => b[1] - a[1])
			.slice(0, count)
			.map(([key]) => key)
	);
	return { layers, retained };
}

// One queue per renderer. A seek and an export must never advance a decoder concurrently.
export function createEditorEffectRenderer() {
	const sessions = new Map<string, EffectSession>();
	const controller = new AbortController();
	let queued = 0;
	let tail: Promise<unknown> = Promise.resolve();
	let idle: ReturnType<typeof setTimeout> | undefined;
	const release = async ({ except }: { except?: ReadonlySet<string> }) => {
		const stale = Array.from(sessions).filter(([key]) => !except?.has(key));
		await Promise.allSettled(
			stale.map(async ([key, session]) => {
				sessions.delete(key);
				await session.close();
			})
		);
	};
	const enqueueCleanup = () => {
		tail = tail.then(() => release({}));
	};
	const render = async ({
		request,
	}: {
		request: IndependentEffectFrameRequest;
	}) => {
		try {
			controller.signal.throwIfAborted();
			const { layers, retained } = planLayers({ request, sessions });
			await release({ except: retained });
			const result = await layers.reduce<Promise<Uint8Array>>(
				async (pending, { key, settings, seconds, duration }) => {
					const input = await pending;
					controller.signal.throwIfAborted();
					const session =
						sessions.get(key) ??
						(await openEffectSession({ settings, signal: controller.signal }));
					const keep = retained.has(key);
					if (keep) sessions.set(key, session);
					try {
						controller.signal.throwIfAborted();
						return await session.draw({ input, seconds, duration });
					} finally {
						if (!keep) await session.close();
					}
				},
				Promise.resolve(request.rgba)
			);
			controller.signal.throwIfAborted();
			return result;
		} catch (error) {
			await release({});
			throw error;
		}
	};
	return {
		frame({ request }: { request: IndependentEffectFrameRequest }) {
			validateFrame({ request });
			controller.signal.throwIfAborted();
			if (queued >= 4) throw new Error("Independent effect queue is full.");
			clearTimeout(idle);
			queued++;
			const pending = tail
				.then(() => render({ request }))
				.finally(() => {
					queued--;
					if (!queued && !controller.signal.aborted)
						idle = setTimeout(enqueueCleanup, SESSION_IDLE_MS);
				});
			tail = pending.catch(() => {});
			return pending;
		},
		async dispose() {
			clearTimeout(idle);
			controller.abort();
			enqueueCleanup();
			await tail;
		},
	};
}
