import { templateInputCount } from "../../qcut-independent-effect/clip-input.js";
import { independentEffectLibrary } from "../../qcut-independent-effect/profiles.js";
import { discoverIndependentEffects } from "../../qcut-independent-effect/vignette-asset.js";
import {
	effectWindow,
	renderIndependentEffect,
} from "../../qcut-independent-effect/render.js";
import { access, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import type {
	JianyingEffectAdjustValue,
	JianyingEffectCategory,
	JianyingEffectDefinition,
	JianyingEffectPanel,
} from "../../jianying-effect/jianying-effect-contract.js";
import { discoverJianyingEffectLibrary } from "../../jianying-effect/catalog.js";
import { ensureQCutManagedEffectPackage } from "../../jianying-effect/download.js";
import { renderJianyingEffectClip } from "../../jianying-effect/render.js";
import {
	inspectJianyingEffectRuntime,
	type JianyingEffectRuntimeInspection,
} from "../../jianying-effect/runtime-discovery.js";
import { probeVideoSource } from "../filters/filter-lab-media.js";
import type {
	CLIRunOptions,
	CLIResult,
	ProgressFn,
} from "./cli-runner/types.js";

interface EffectLabLibrary {
	effects: JianyingEffectDefinition[];
	categories: JianyingEffectCategory[];
}

interface EffectVideoProbe {
	width: number;
	height: number;
	duration: number;
}

export interface EffectLabHandlerDependencies {
	loadLibrary: () => Promise<EffectLabLibrary>;
	inspectRuntime: () => Promise<JianyingEffectRuntimeInspection>;
	ensurePackage: typeof ensureQCutManagedEffectPackage;
	renderEffect: typeof renderJianyingEffectClip;
	probeVideo: (options: {
		filePath: string;
		signal: AbortSignal;
	}) => Promise<EffectVideoProbe>;
}

const DEFAULT_DEPENDENCIES: EffectLabHandlerDependencies = {
	loadLibrary: discoverJianyingEffectLibrary,
	inspectRuntime: inspectJianyingEffectRuntime,
	ensurePackage: ensureQCutManagedEffectPackage,
	renderEffect: renderJianyingEffectClip,
	probeVideo: probeVideoSource,
};

const MAX_DIMENSION = 16_384;
const MAX_FRAME_RATE = 240;
const MAX_TIMELINE_SECONDS = 24 * 60 * 60;
const MAX_LIST_RESULTS = 10_000;

function normalized({ value }: { value: string }): string {
	return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function resolvePanel({
	value,
}: {
	value?: string;
}): JianyingEffectPanel | undefined {
	if (!value) return;
	if (value === "effects2" || value === "face-prop") return value;
	throw new Error("--panel must be effects2 or face-prop.");
}

function categoryNamesById({
	categories,
}: {
	categories: JianyingEffectCategory[];
}): Map<string, string[]> {
	const names = new Map<string, string[]>();
	for (const category of categories) {
		for (const categoryId of category.categoryIds) {
			const current = names.get(categoryId) ?? [];
			if (!current.includes(category.name)) current.push(category.name);
			names.set(categoryId, current);
		}
	}
	return names;
}

function categoryFilterIds({
	category,
	categories,
}: {
	category?: string;
	categories: JianyingEffectCategory[];
}): Set<string> | undefined {
	if (!category?.trim()) return;
	const needle = normalized({ value: category });
	const matches = categories.filter(
		(entry) =>
			normalized({ value: entry.id }) === needle ||
			normalized({ value: entry.name }) === needle
	);
	if (matches.length === 0) {
		throw new Error(`Unknown Effect Lab category: ${category}`);
	}
	return new Set(matches.flatMap((entry) => entry.categoryIds));
}

function searchableText({
	effect,
	categoryNames,
}: {
	effect: JianyingEffectDefinition;
	categoryNames: Map<string, string[]>;
}): string {
	return normalized({
		value: [
			effect.id,
			effect.effectId,
			effect.resourceId,
			effect.packageHash,
			effect.name,
			effect.panel,
			...effect.categoryIds,
			...effect.categoryIds.flatMap((id) => categoryNames.get(id) ?? []),
		].join(" "),
	});
}

function effectRow({
	catalogOnly = false,
	independent = false,
	effect,
	categoryNames,
}: {
	effect: JianyingEffectDefinition;
	independent?: boolean;
	catalogOnly?: boolean;
	categoryNames: Map<string, string[]>;
}) {
	return {
		...(independent ? { inputCount: templateInputCount(effect) ?? 1 } : {}),
		id: effect.id,
		effectId: effect.effectId,
		resourceId: effect.resourceId,
		packageHash: effect.packageHash,
		name: effect.name,
		panel: effect.panel,
		categoryIds: effect.categoryIds,
		categories: [
			...new Set(
				effect.categoryIds.flatMap((id) => categoryNames.get(id) ?? [])
			),
		],
		defaultDurationMs: effect.defaultDurationMs,
		access: effect.access,
		supported: catalogOnly ? null : effect.supported,
		unsupportedReason: catalogOnly ? undefined : effect.unsupportedReason,
		requiresAlgorithm: effect.requiresAlgorithm,
		installed: catalogOnly ? null : effect.installed,
		downloadable: effect.downloadable,
		adjustParameters: effect.adjustParameters,
	};
}

function positiveInteger({
	value,
	defaultValue,
	label,
	maximum,
}: {
	value: number | undefined;
	defaultValue: number;
	label: string;
	maximum: number;
}): number {
	const candidate = value ?? defaultValue;
	if (
		!Number.isSafeInteger(candidate) ||
		candidate <= 0 ||
		candidate > maximum
	) {
		throw new Error(`${label} must be an integer from 1 to ${maximum}.`);
	}
	return candidate;
}

function positiveNumber({
	value,
	defaultValue,
	label,
	maximum,
}: {
	value: number | string | undefined;
	defaultValue: number;
	label: string;
	maximum: number;
}): number {
	const candidate = value === undefined ? defaultValue : Number(value);
	if (!Number.isFinite(candidate) || candidate <= 0 || candidate > maximum) {
		throw new Error(`${label} must be greater than 0 and at most ${maximum}.`);
	}
	return candidate;
}

function nonNegativeNumber({
	value,
	label,
	maximum,
}: {
	value: number | undefined;
	label: string;
	maximum: number;
}): number {
	const candidate = value ?? 0;
	if (!Number.isFinite(candidate) || candidate < 0 || candidate > maximum) {
		throw new Error(`${label} must be from 0 to ${maximum}.`);
	}
	return candidate;
}

function evenDimension({ value }: { value: number }): number {
	return value % 2 === 0 ? value : value - 1;
}

function parseAdjustments({
	values,
	definition,
}: {
	values: string[];
	definition: JianyingEffectDefinition;
}): JianyingEffectAdjustValue[] {
	const limits = new Map(definition.adjustParameters.map((p) => [p.key, p]));
	const supplied = new Set<string>();
	return values.map((assignment) => {
		const separator = assignment.indexOf("=");
		const key = assignment.slice(0, separator).trim();
		const value = Number(assignment.slice(separator + 1));
		const range = limits.get(key);
		if (separator <= 0 || !range) {
			throw new Error(
				`Unknown adjustment for ${definition.name}: ${key || assignment}`
			);
		}
		if (
			!assignment.slice(separator + 1).trim() ||
			!Number.isFinite(value) ||
			value < range.minimum ||
			value > range.maximum
		) {
			throw new Error(
				`Adjustment ${key} must be between ${range.minimum} and ${range.maximum}.`
			);
		}
		if (supplied.has(key))
			throw new Error("Duplicate effect adjustment: " + key);
		supplied.add(key);
		return { key, value };
	});
}

function resolveEffect({
	selector,
	effects,
}: {
	selector: string;
	effects: JianyingEffectDefinition[];
}): JianyingEffectDefinition {
	const needle = normalized({ value: selector });
	if (!needle) throw new Error("--effect is required.");
	const exact = effects.filter((effect) =>
		[
			effect.id,
			effect.effectId,
			effect.resourceId,
			effect.packageHash,
			effect.name,
		].some((value) => normalized({ value }) === needle)
	);
	if (exact.length === 1) return exact[0];
	if (exact.length > 1) {
		throw new Error(
			`Effect selector is ambiguous: ${selector}. Use the QCut effect ID instead.`
		);
	}
	const partial = effects.filter((effect) =>
		normalized({ value: effect.name }).includes(needle)
	);
	if (partial.length === 1) return partial[0];
	if (partial.length === 0) {
		throw new Error(`No Effect Lab effect matches: ${selector}`);
	}
	throw new Error(
		`Effect selector matches ${partial.length} effects: ${partial
			.slice(0, 5)
			.map((effect) => `${effect.name} (${effect.id})`)
			.join(", ")}`
	);
}

async function browseEffects({
	options,
	requireQuery,
	dependencies,
}: {
	options: CLIRunOptions;
	requireQuery: boolean;
	dependencies: EffectLabHandlerDependencies;
}): Promise<CLIResult> {
	const query = options.query?.trim() ?? "";
	if (requireQuery && !query) throw new Error("--query is required.");
	const independent = options.command === "effect-lab-list-independent";
	const catalogOnly = options.effectCatalogOnly === true;
	const filterAvailability = options.installedOnly || options.supportedOnly;
	if (catalogOnly && !independent)
		throw new Error("--catalog-only requires effect-lab list-independent.");
	if (catalogOnly && filterAvailability)
		throw new Error(
			"--catalog-only cannot be combined with --supported-only or --installed-only."
		);
	const library = independent
		? independentEffectLibrary()
		: await dependencies.loadLibrary();
	const panel = resolvePanel({ value: options.panel });
	const categoryIds = categoryFilterIds({
		category: options.category,
		categories: library.categories,
	});
	const categoryNames = categoryNamesById({ categories: library.categories });
	const queryNeedle = normalized({ value: query });
	const candidates = library.effects.filter((effect) => {
		if (panel && effect.panel !== panel) return false;
		if (
			categoryIds &&
			!effect.categoryIds.some((categoryId) => categoryIds.has(categoryId))
		) {
			return false;
		}
		return (
			queryNeedle.length === 0 ||
			searchableText({ effect, categoryNames }).includes(queryNeedle)
		);
	});
	const limit = positiveInteger({
		value: options.limit,
		defaultValue: candidates.length || 1,
		label: "--limit",
		maximum: MAX_LIST_RESULTS,
	});
	// Count metadata matches before loading material bytes. Availability filters need every candidate.
	const page = filterAvailability ? candidates : candidates.slice(0, limit);
	const inspected =
		independent && !catalogOnly && page.length
			? (
					await discoverIndependentEffects({
						effectIds: new Set(page.map(({ effectId }) => effectId)),
					})
				).effects
			: page;
	const matching = inspected.filter(
		(effect) =>
			(!options.installedOnly || effect.installed) &&
			(!options.supportedOnly || effect.supported)
	);
	const returned = matching
		.slice(0, limit)
		.map((effect) =>
			effectRow({ effect, categoryNames, independent, catalogOnly })
		);

	return {
		success: true,
		data: {
			...(independent ? { availabilityChecked: !catalogOnly } : {}),
			total: library.effects.length,
			matching: filterAvailability ? matching.length : candidates.length,
			returned: returned.length,
			query: query || undefined,
			filters: {
				panel,
				category: options.category,
				installedOnly: Boolean(options.installedOnly),
				supportedOnly: Boolean(options.supportedOnly),
			},
			effects: returned,
		},
	};
}

export function handleEffectLabList(
	options: CLIRunOptions,
	dependencies: EffectLabHandlerDependencies = DEFAULT_DEPENDENCIES
): Promise<CLIResult> {
	return browseEffects({ options, requireQuery: false, dependencies });
}

export function handleEffectLabSearch(
	options: CLIRunOptions,
	dependencies: EffectLabHandlerDependencies = DEFAULT_DEPENDENCIES
): Promise<CLIResult> {
	return browseEffects({ options, requireQuery: true, dependencies });
}

export async function handleEffectLabDoctor(
	_options: CLIRunOptions,
	dependencies: EffectLabHandlerDependencies = DEFAULT_DEPENDENCIES
): Promise<CLIResult> {
	const inspection = await dependencies.inspectRuntime();
	const installedCount = inspection.effects.filter(
		(effect) => effect.installed
	).length;
	const supportedCount = inspection.effects.filter(
		(effect) => effect.supported
	).length;
	return {
		success: inspection.status.state === "ready",
		data: {
			state: inspection.status.state,
			platform: inspection.status.platform,
			bridgeReady: inspection.status.bridgeReady,
			availableCount: inspection.status.availableCount,
			totalCount: inspection.effects.length,
			installedCount,
			supportedCount,
			lockedCount: inspection.effects.length - supportedCount,
			categoryCount: inspection.status.categories.length,
			message: inspection.status.message,
		},
		...(inspection.status.state === "ready"
			? {}
			: { error: inspection.status.message }),
	};
}

export async function handleEffectLabRender(
	options: CLIRunOptions,
	onProgress: ProgressFn,
	dependencies: EffectLabHandlerDependencies = DEFAULT_DEPENDENCIES,
	signal?: AbortSignal
): Promise<CLIResult> {
	if (options.effectCatalogOnly)
		throw new Error("--catalog-only requires effect-lab list-independent.");
	const independent = options.command === "effect-lab-render-independent";
	const effectInputs = options.effectInputs?.map((file) => {
		if (!file.trim()) throw new Error("Empty --effect-input path.");
		return path.resolve(file);
	});
	if (effectInputs?.length && !independent)
		throw new Error("--effect-input requires render-independent.");
	const selector = options.effect?.trim();
	if (!selector) throw new Error("--effect is required.");
	const input = path.resolve(options.input?.trim() || "");
	if (!options.input?.trim()) throw new Error("--input is required.");
	signal?.throwIfAborted();
	if (!(await stat(input).catch(() => null))?.isFile())
		throw new Error(`Input video is not readable: ${input}`);
	await access(input).catch(() => {
		throw new Error(`Input video is not readable: ${input}`);
	});

	onProgress({
		stage: "discover",
		percent: 5,
		message: independent
			? "Reading built-in effect profiles"
			: "Reading Effect Lab cache",
	});
	const inspection = independent
		? undefined
		: await dependencies.inspectRuntime();
	if (inspection && inspection.status.state !== "ready") {
		throw new Error(inspection.status.message);
	}
	const library = inspection
		? { effects: inspection.effects, categories: inspection.status.categories }
		: independentEffectLibrary();
	const candidate = resolveEffect({
		selector,
		effects: library.effects,
	});
	const definition = independent
		? (
				await discoverIndependentEffects({
					effectIds: new Set([candidate.effectId]),
					signal,
				})
			).effects[0]
		: candidate;
	if (!definition)
		throw new Error(`Missing independent effect: ${candidate.name}`);
	if (!definition.supported) {
		throw new Error(
			definition.unsupportedReason ?? `${definition.name} is not renderable.`
		);
	}
	if (
		effectInputs?.length &&
		effectInputs.length >= (templateInputCount(definition) ?? 1)
	)
		throw new Error(`Too many additional inputs for ${definition.name}.`);
	const adjustValues = parseAdjustments({
		values: options.effectAdjustments ?? [],
		definition,
	});
	const outputPath = path.resolve(
		options.output ??
			path.join(
				options.outputDir,
				`${path.parse(input).name}-${definition.effectId}.mp4`
			)
	);
	if (outputPath === input || effectInputs?.includes(outputPath))
		throw new Error("Output cannot overwrite the input video.");
	const outputExists = await stat(outputPath)
		.then(() => true)
		.catch(() => false);
	if (outputExists && !options.force) {
		throw new Error(
			`Output already exists: ${outputPath}. Pass --force to replace it.`
		);
	}

	onProgress({
		stage: "prepare",
		percent: 15,
		message: independent
			? "Preparing independent effect"
			: "Preparing local effect package",
	});
	const probe = await dependencies.probeVideo({
		filePath: input,
		signal: signal ?? AbortSignal.timeout(30000),
	});
	const width = evenDimension({
		value: positiveInteger({
			value: options.width,
			defaultValue: probe.width,
			label: "--width",
			maximum: MAX_DIMENSION,
		}),
	});
	const height = evenDimension({
		value: positiveInteger({
			value: options.height,
			defaultValue: probe.height,
			label: "--height",
			maximum: MAX_DIMENSION,
		}),
	});
	if (width < 2 || height < 2) {
		throw new Error("Output dimensions must be at least 2x2.");
	}
	const frameRate = positiveNumber({
		value: options.fps,
		defaultValue: 30,
		label: "--fps",
		maximum: MAX_FRAME_RATE,
	});
	const startSeconds = nonNegativeNumber({
		value: options.startTime,
		label: "--start-time",
		maximum: MAX_TIMELINE_SECONDS,
	});
	const durationSeconds = positiveNumber({
		value: options.duration,
		defaultValue: definition.defaultDurationMs / 1000,
		label: "--duration",
		maximum: MAX_TIMELINE_SECONDS,
	});
	effectWindow({ frameRate, startSeconds, durationSeconds });
	const cachedPackage = independent
		? undefined
		: await dependencies.ensurePackage({
				effectId: definition.effectId,
			});
	await mkdir(path.dirname(outputPath), { recursive: true });

	onProgress({
		stage: "render",
		percent: 25,
		message: `Rendering ${definition.name}`,
	});
	const request = {
		inputPath: input,
		outputPath,
		width,
		height,
		frameRate,
		startSeconds,
		durationSeconds,
		adjustValues,
	};
	const counts =
		inspection && cachedPackage
			? await dependencies.renderEffect({
					...request,
					inspection,
					definition: { ...definition, packagePath: cachedPackage.packagePath },
				})
			: await renderIndependentEffect({
					...request,
					effectInputs,
					definition,
					signal,
					force: options.force,
				});
	onProgress({
		stage: "complete",
		percent: 100,
		message: "Effect render complete",
	});

	return {
		success: true,
		outputPath,
		duration: probe.duration,
		data: {
			...(independent ? { backend: "qcut-independent", effectInputs } : {}),
			effect: effectRow({
				independent,
				effect: definition,
				categoryNames: categoryNamesById({
					categories: library.categories,
				}),
			}),
			inputPath: input,
			outputPath,
			width,
			height,
			frameRate,
			startSeconds,
			durationSeconds,
			adjustValues,
			...counts,
		},
	};
}
