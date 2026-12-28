import { prepareCatalogVision } from "./vision-warmup.js";
import { hasReactiveSpectrum, FEATURE_BANDS } from "./reactive-spectrum.js";
import { BASS_EFFECT_ID } from "./bass-spectrum.js";
import {
	recentHistoryFrame,
	renderCover,
	requireContinuity,
	retainedHistoryFrames,
	validateSequence,
} from "./editor-history.js";
import { PLAYER_BANDS, PLAYER_EFFECT_ID } from "./player-spectrum.js";
import { cameraWorkerKind } from "./camera-session.js";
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
	const { effects, categories } = await discoverIndependentEffects();
	const available = effects.filter((effect) => effect.supported);
	const availableCount = available.length;
	void prepareCatalogVision({
		available: new Set(available.map((effect) => effect.effectId)),
	}).catch(() => {
		/* A failed warmup must not hide the rest of the library. */
	});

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
	validateSequence({ request });
	let inputBytes = 0;
	for (const {
		effectId,
		packageHash,
		frame,
		slots,
		spectrum,
		durationSeconds,
		adjustValues = [],
	} of effects) {
		const definition = independentDefinition({ effectId, packageHash });
		if (slots !== undefined) {
			const profile = independentEffectProfile(definition);
			if (
				request.still ||
				profile.family !== "template" ||
				!Array.isArray(slots) ||
				slots.length !== profile.count
			)
				throw new Error("Unexpected template inputs.");
			for (const plane of slots) {
				if (
					!(plane instanceof Uint8Array) ||
					plane.byteLength !== rgba.byteLength
				)
					throw new Error("Invalid template input plane.");
				inputBytes += plane.byteLength;
				if (inputBytes > 256 * 1024 * 1024)
					throw new Error("Template inputs exceed frame budget.");
			}
		}
		const reactive = hasReactiveSpectrum(definition);
		const bass = definition.effectId === BASS_EFFECT_ID;
		if (
			spectrum !== undefined &&
			((!reactive && !bass && definition.effectId !== PLAYER_EFFECT_ID) ||
				!(spectrum instanceof Float32Array) ||
				spectrum.length !==
					(reactive ? FEATURE_BANDS : bass ? 1 : PLAYER_BANDS) ||
				spectrum.some(
					(value) =>
						!Number.isFinite(value) ||
						value < 0 ||
						value > (bass ? 1 : Math.fround(1.2))
				))
		)
			throw new Error("Invalid independent player audio.");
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
	const priorities = new Map<
		string,
		{ rank: number; slots: number; frames: number }
	>();
	const layers = effects.map((item) => {
		const definition = independentDefinition(item);
		const profile = independentEffectProfile(definition);
		const { family } = profile;
		const history = retainedHistoryFrames({ profile });
		if (history && !request.sequenceId && !request.still)
			throw new Error(
				"This effect requires an editor sequence or sequential CLI rendering."
			);
		const settings: EffectSessionSettings = {
			definition,
			width,
			height,
			frameRate,
			adjustValues: item.adjustValues,
		};
		const key = JSON.stringify(
			history
				? [settings, request.sequenceId, item.layerIndex, item.durationSeconds]
				: settings
		);
		const vision =
			profile.family === "face-prop" || profile.family === "portrait-effect";
		const startsProcess =
			vision ||
			family === "template" ||
			family === "plate" ||
			family === "lumi" ||
			family === "magnifier" ||
			family === "seek" ||
			Boolean(cameraWorkerKind({ profile })) ||
			(process.platform === "darwin" && profile.family === "signal");
		const paired = profile.family === "plate" && Boolean(profile.behind);
		const extraFrame =
			profile.family === "plate" &&
			(profile.underlay || profile.kind === "bat-flight");
		const cost = startsProcess ? 4 : family === "sequence" ? 2 : 0;
		priorities.set(key, {
			rank: cost + Number(sessions.has(key)) + (history ? 16 : 0),
			slots:
				profile.family === "face-prop" && profile.requiresMatte
					? 3
					: vision || paired
						? 2
						: 1,
			frames:
				1 +
				(profile.family === "template" ? profile.count : 0) +
				history +
				Number(paired) +
				Number(Boolean(extraFrame)),
		});
		return {
			key,
			history,
			frame: item.frame,
			spectrum: item.spectrum,
			slots: item.slots,
			settings,
			seconds: item.frame / frameRate,
			duration: item.durationSeconds,
		};
	});
	const byPriority = [...priorities].sort((a, b) => b[1].rank - a[1].rank);
	// A 4K ring may by itself exceed the normal retention budget. Allow one full ring.
	const largestHistory = Math.max(0, ...layers.map(({ history }) => history));
	const frameBudget = Math.max(
		Math.floor(MAX_SESSION_FRAME_BYTES / rgba.byteLength),
		largestHistory ? largestHistory + 1 : 0
	);
	let slots = 0,
		frames = 0;
	const retained = new Set<string>();
	// Leave enough headroom for the largest uncached layer in either budget.
	const remaining = byPriority.map(([, item]) => item);
	for (const [key, entry] of byPriority) {
		remaining.shift();
		const spareSlots = Math.max(0, ...remaining.map((item) => item.slots));
		const spareFrames = Math.max(0, ...remaining.map((item) => item.frames));
		if (
			slots + entry.slots + spareSlots > MAX_SESSIONS ||
			frames + entry.frames + spareFrames > frameBudget
		)
			break;
		retained.add(key);
		slots += entry.slots;
		frames += entry.frames;
	}
	const canRepeat =
		!layers.some((layer) => layer.slots) &&
		largestHistory > 0 &&
		(frames + 2) * rgba.byteLength <= MAX_SESSION_FRAME_BYTES;
	return { layers, retained, canRepeat };
}

// One queue per renderer. A seek and an export must never advance a decoder concurrently.
export function createEditorEffectRenderer() {
	const sessions = new Map<string, EffectSession>();
	const nextFrames = new Map<string, number>();
	const recent = recentHistoryFrame();
	const controller = new AbortController();
	let queued = 0;
	let tail: Promise<unknown> = Promise.resolve();
	let idle: ReturnType<typeof setTimeout> | undefined;
	const release = async ({ except }: { except?: ReadonlySet<string> }) => {
		if (!except) recent.clear();
		const stale = Array.from(sessions).filter(([key]) => !except?.has(key));
		await Promise.allSettled(
			stale.map(async ([key, session]) => {
				nextFrames.delete(key);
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
			const { layers, retained, canRepeat } = planLayers({ request, sessions });
			if (request.still) {
				const [{ settings, history }] = layers;
				const session = await openEffectSession({
					initialFrame: "timeline",
					settings,
					signal: controller.signal,
				});
				try {
					return await renderCover({
						request,
						session,
						history,
						signal: controller.signal,
					});
				} finally {
					await session.close();
				}
			}
			const key = canRepeat
				? JSON.stringify(
						layers.map(({ key, frame, duration, spectrum }) => [
							key,
							frame,
							duration,
							spectrum,
						])
					)
				: "";
			if (key) {
				const cached = recent.find({ key, input: request.rgba });
				if (cached) return cached;
			}
			recent.clear();
			requireContinuity({ layers, retained, nextFrames });
			// A restart at frame zero must drop the previous tracker, including a completed one-shot.
			const continuing = new Set(retained);
			for (const { key, history, frame } of layers) {
				if (history && frame === 0) continuing.delete(key);
			}
			await release({ except: continuing });
			const result = await layers.reduce<Promise<Uint8Array>>(
				async (
					pending,
					{ key, settings, seconds, duration, history, frame, spectrum, slots }
				) => {
					const input = await pending;
					controller.signal.throwIfAborted();
					const session =
						sessions.get(key) ??
						(await openEffectSession({
							forwardOnly: !!history,
							settings,
							signal: controller.signal,
							initialFrame: "timeline",
						}));
					const keep = retained.has(key);
					if (keep) sessions.set(key, session);
					try {
						controller.signal.throwIfAborted();
						const output = await session.draw({
							input,
							seconds,
							duration,
							...(spectrum ? { spectrum } : {}),
							...(slots ? { slots } : {}),
						});
						if (history) nextFrames.set(key, frame + 1);
						return output;
					} finally {
						if (!keep) await session.close();
					}
				},
				Promise.resolve(request.rgba)
			);
			controller.signal.throwIfAborted();
			if (key) recent.store({ key, input: request.rgba, output: result });
			return result;
		} catch (error) {
			if (!request.still) await release({});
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
