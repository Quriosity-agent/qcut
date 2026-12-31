import { MEDIA_CATALOG } from "../transitions/independent-catalog.js";
import path from "node:path";
import {
	JIANYING_TRANSITION_GROUPS,
	JIANYING_TRANSITIONS,
	resolveJianyingTransition,
} from "../../jianying-transition/jianying-transition-catalog.js";
import { renderJianyingTransition } from "../../jianying-transition/render.js";
import { inspectJianyingTransitionRuntime } from "../../jianying-transition/runtime-discovery.js";
import { renderIndependentTransition } from "../transitions/independent-render.js";
import {
	INDEPENDENT_TRANSITIONS,
	STANDARD_LAB_PRESETS,
	resolveIndependentPreset,
} from "../transitions/independent-presets.js";
import { STANDARD_TRANSITION_BINDINGS } from "../transitions/standard-transition-bindings.js";
import { inspectIndependentRuntime } from "../transitions/independent-runtime.js";
import type {
	CLIRunOptions,
	CLIResult,
	ProgressFn,
} from "./cli-runner/types.js";

function transitionEngine({
	engine = "jianying-local",
}: Pick<CLIRunOptions, "engine">) {
	if (engine === "jianying-local" || engine === "independent") return engine;
	throw new Error("Use --engine jianying-local or --engine independent.");
}

export function handleTransitionList(
	options: Pick<CLIRunOptions, "engine"> = {}
): CLIResult {
	const backend = transitionEngine(options);
	if (backend === "independent") {
		return {
			success: true,
			data: { backend, transitions: INDEPENDENT_TRANSITIONS },
		};
	}
	return {
		success: true,
		data: {
			backend,
			groups: JIANYING_TRANSITION_GROUPS,
			transitions: JIANYING_TRANSITIONS,
		},
	};
}

export async function handleTransitionDoctor(
	options: Pick<CLIRunOptions, "engine"> = {}
): Promise<CLIResult> {
	if (transitionEngine(options) === "independent") {
		return { success: true, data: await inspectIndependentRuntime() };
	}
	const inspection = await inspectJianyingTransitionRuntime();
	return {
		success: inspection.status.state === "ready",
		data: inspection.status,
		...(inspection.status.state === "ready"
			? {}
			: { error: inspection.status.message }),
	};
}

function parseOptionalPositiveNumber({
	value,
	label,
}: {
	value: number | string | undefined;
	label: string;
}): number | undefined {
	if (value === undefined) return undefined;
	const parsed = typeof value === "number" ? value : Number(value);
	if (!Number.isFinite(parsed) || parsed <= 0) {
		throw new Error(`${label} must be a positive number.`);
	}
	return parsed;
}

function requireOption({
	value,
	flag,
}: {
	value: string | undefined;
	flag: string;
}): string {
	const trimmed = typeof value === "string" ? value.trim() : "";
	if (!trimmed) throw new Error(`${flag} is required.`);
	return trimmed;
}

function resolveRenderPreset({
	independent,
	value,
}: {
	independent: boolean;
	value: string;
}) {
	if (independent) {
		const preset = resolveIndependentPreset({ value });
		if (preset) return preset;
		const media = MEDIA_CATALOG.find(
			({ id, localizedName }) => value === id || value === localizedName.trim()
		);
		if (media)
			throw new Error(
				`Missing or incompatible local QCut media for ${media.id}. On macOS import it with research/independent-transitions/import_ae_media.py --packages <Packages> --preset ${media.id}.`
			);
		const choices = INDEPENDENT_TRANSITIONS.map(({ id }) => id).join(", ");
		throw new Error(
			`Unknown independent transition preset: ${value}. Choose ${choices}.`
		);
	}
	const transition = resolveJianyingTransition({ value });
	if (!transition) {
		throw new Error(`Unknown Transition Lab preset: ${value}`);
	}
	if (transition.runtimeKind === "ai-generation") {
		throw new Error(
			`Transition Lab preset “${transition.localizedName}” requires QCut AI first/last-frame generation and cannot use transition render --input-a/--input-b.`
		);
	}
	return transition;
}

function resolveRenderSelector({
	preset,
	engine,
}: Pick<CLIRunOptions, "preset" | "engine">) {
	const value = requireOption({ value: preset, flag: "--preset" });
	if (
		engine === "jianying-local" ||
		(!engine && process.platform !== "darwin")
	) {
		return value;
	}
	const binding = STANDARD_TRANSITION_BINDINGS.get(value);
	if (binding) return binding.hostId;
	// Resolve names through the catalog before checking both parts of the lab identity.
	const definition = resolveJianyingTransition({ value });
	if (!definition) return value;
	const match = STANDARD_LAB_PRESETS.find(
		({ nativeId, packageHash }) =>
			nativeId === definition.id && packageHash === definition.metadataMd5
	);
	return match?.id ?? value;
}

export async function handleTransitionRender(
	options: CLIRunOptions,
	onProgress: ProgressFn,
	signal?: AbortSignal
): Promise<CLIResult> {
	const value = resolveRenderSelector(options);
	const preset = resolveIndependentPreset({ value });
	const independent =
		transitionEngine(options) === "independent" ||
		(options.engine === undefined &&
			((preset !== undefined && value !== preset.localizedName.trim()) ||
				(process.platform === "darwin" &&
					STANDARD_LAB_PRESETS.some(({ id }) => id === value))));
	const transition = resolveRenderPreset({ independent, value });
	if (!independent && options.seed !== undefined)
		throw new Error("--seed requires the independent transition engine.");
	if (!independent && options.layoutDraws !== undefined)
		throw new Error(
			"--layout-draws requires the independent transition engine."
		);
	if (!independent && options.tweenClock !== undefined)
		throw new Error(
			"--tween-clock requires the independent transition engine."
		);
	if (!independent && options.tunnelClock !== undefined)
		throw new Error(
			"--tunnel-clock requires the independent transition engine."
		);
	const inputA = path.resolve(
		requireOption({ value: options.inputA, flag: "--input-a" })
	);
	const inputB = path.resolve(
		requireOption({ value: options.inputB, flag: "--input-b" })
	);
	const outputPath = path.resolve(
		options.output ??
			path.join(
				options.outputDir,
				`${path.parse(inputA).name}-${transition.id}.mp4`
			)
	);
	const request = {
		presetId: transition.id,
		...(options.seed === undefined ? {} : { layoutSeed: options.seed }),
		...(options.layoutDraws === undefined
			? {}
			: { layoutDraws: options.layoutDraws }),
		...(options.tweenClock === undefined
			? {}
			: { tweenClock: options.tweenClock }),
		...(options.tunnelClock === undefined
			? {}
			: { tunnelClock: options.tunnelClock }),
		inputA,
		inputB,
		outputPath,
		duration: parseOptionalPositiveNumber({
			value: options.duration,
			label: "--duration",
		}),
		fps: parseOptionalPositiveNumber({ value: options.fps, label: "--fps" }),
		width: parseOptionalPositiveNumber({
			value: options.width,
			label: "--width",
		}),
		height: parseOptionalPositiveNumber({
			value: options.height,
			label: "--height",
		}),
		overwrite: options.force === true,
	};
	const result = independent
		? await renderIndependentTransition({ request, onProgress, signal })
		: await renderJianyingTransition({ request, onProgress });
	return {
		success: true,
		outputPath: result.outputPath,
		duration: result.duration,
		data: result,
	};
}
