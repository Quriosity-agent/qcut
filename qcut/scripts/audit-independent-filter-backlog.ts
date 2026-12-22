import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import type {
	JianyingFilterCatalogCard,
	JianyingFilterCatalogExport,
} from "../electron/jianying-filter/jianying-filter-catalog-export.js";
import { exportCatalogDefault } from "../electron/native-pipeline/cli/cli-handlers-filter-lab-catalog.js";
import { jianyingFilterCacheRoots } from "../electron/native-pipeline/filters/filter-lab-lut.js";
import {
	selectIndependentCatalog,
	supportsIndependentLut,
} from "../electron/qcut-independent-filter/lut-catalog.js";
import { supportsIndependentGraph } from "../electron/qcut-independent-filter/graph-data.js";
import { QCUT_FOG_RESOURCE } from "../electron/qcut-independent-filter/contract.js";
import {
	countFilterSkinProviders,
	filterSkinProvider,
} from "../electron/qcut-independent-filter/skin-provider.js";
import { mapWithConcurrency } from "../electron/lib/map-with-concurrency.js";

function identity({ resourceId, version }: JianyingFilterCatalogCard) {
	return `${resourceId}/${version}`;
}

function countByCache({ cards }: { cards: JianyingFilterCatalogCard[] }) {
	const counts = { cached: 0, partial: 0, uncached: 0 };
	for (const card of cards) counts[card.cacheStatus]++;
	return counts;
}

function countByImplementation({
	cards,
}: {
	cards: JianyingFilterCatalogCard[];
}) {
	const counts: Record<string, number> = {};
	for (const card of cards)
		counts[card.implementation] = (counts[card.implementation] ?? 0) + 1;
	return counts;
}

export function summarizeFilterBacklog({
	catalog,
	maskProvider = filterSkinProvider(),
}: {
	catalog: JianyingFilterCatalogExport;
	maskProvider?: ReturnType<typeof filterSkinProvider>;
}) {
	// The shelf adds a built-in Fog card even when the audited snapshot lacks that version.
	const source = new Set(catalog.cards.map(identity));
	const configured = selectIndependentCatalog({
		catalog,
		maskProvider,
	}).cards.filter((card) => source.has(identity(card)));
	const metalCards = configured.filter(
		(card) =>
			card.resourceId === QCUT_FOG_RESOURCE ||
			supportsIndependentLut({ card }) ||
			supportsIndependentGraph({ card })
	);
	const metal = new Set(metalCards.map(identity));
	const remaining = catalog.cards.filter((card) => !metal.has(identity(card)));
	const independentMaskProvider =
		maskProvider === "jianying-local-skin-v1"
			? "qcut-onnx-skin-v1"
			: maskProvider;
	const independent =
		maskProvider === independentMaskProvider
			? configured
			: selectIndependentCatalog({
					catalog,
					maskProvider: independentMaskProvider,
				}).cards;
	const supported = new Set(independent.map(identity));
	const independentRemaining = catalog.cards.filter(
		(card) => !supported.has(identity(card))
	);
	return {
		remaining,
		independentRemaining,
		summary: {
			catalogCount: catalog.cards.length,
			catalogByCache: countByCache(catalog),
			configuredMaskProvider: maskProvider,
			independentMaskProvider,
			metalCatalogCount: metalCards.length,
			otherRendererCount: configured.length - metalCards.length,
			...countFilterSkinProviders({ cards: metalCards }),
			remainingCount: remaining.length,
			counts: countByImplementation({ cards: remaining }),
			independentCatalogCount:
				catalog.cards.length - independentRemaining.length,
			independentRemainingCount: independentRemaining.length,
			independentRemainingByCache: countByCache({
				cards: independentRemaining,
			}),
			independentRemainingByImplementation: countByImplementation({
				cards: independentRemaining,
			}),
		},
	};
}

async function inspectPackages({
	remaining,
}: {
	remaining: JianyingFilterCatalogCard[];
}) {
	const roots = [...new Set(jianyingFilterCacheRoots().map(dirname))].reverse();
	return mapWithConcurrency({
		items: remaining,
		limit: 6,
		task: async ({ item: card }) => {
			const candidates = roots.flatMap((root) =>
				["artistEffect", "effect"].map((container) =>
					join(root, container, card.resourceId, card.version ?? "missing")
				)
			);
			const directories = await Promise.all(
				candidates.map(async (path) => {
					try {
						return (await stat(path)).isDirectory() ? path : null;
					} catch {
						return null;
					}
				})
			);
			const root = directories.find(Boolean);
			const files = root
				? await readdir(root, { recursive: true, withFileTypes: true })
				: [];
			if (files.length > 10000 || files.some((file) => file.isSymbolicLink()))
				throw new Error(`Unsafe package: ${card.resourceId}`);
			const background = files.filter(
				(file) =>
					file.isFile() && /^filter_bg\.(png|3dl(?:\.vf)?)$/.test(file.name)
			);
			const lutPairs = await Promise.all(
				background.map(async (file) => {
					const bgPath = join(file.parentPath, file.name);
					const skinPath = join(
						file.parentPath,
						file.name.replace("filter_bg", "filter_skin")
					);
					try {
						const sizes = await Promise.all(
							[bgPath, skinPath].map(async (path) => (await stat(path)).size)
						);
						if (sizes.some((size) => size > 16 * 1024 * 1024))
							throw new Error("LUT exceeds audit size limit");
						const [bg, skin] = await Promise.all([
							readFile(bgPath),
							readFile(skinPath),
						]);
						const extension = file.name.slice("filter_bg.".length);
						const formats: Record<string, string> = {
							png: "tiled",
							"3dl.vf": "vf",
							"3dl": "adobe-3dl",
						};
						return {
							format: formats[extension],
							equalBytes: bg.equals(skin),
							backgroundSha256: createHash("sha256").update(bg).digest("hex"),
							skinSha256: createHash("sha256").update(skin).digest("hex"),
						};
					} catch (error) {
						return {
							error: error instanceof Error ? error.message : String(error),
						};
					}
				})
			);
			return {
				resourceId: card.resourceId,
				version: card.version,
				title: card.title,
				implementation: card.implementation,
				cacheStatus: card.cacheStatus,
				availableInLegacyBackend: card.available,
				requirements: card.requirements ?? [],
				sdkModel: card.sdkModel,
				packagePresent: Boolean(root),
				fileCount: files.length,
				lutPairs,
				migrationComplete: false,
			};
		},
	});
}

if (import.meta.main) {
	const { values } = parseArgs({ options: { output: { type: "string" } } });
	if (!values.output)
		throw new Error(
			"--output is required; package data is not written to Git."
		);
	const { remaining, independentRemaining, summary } = summarizeFilterBacklog({
		catalog: await exportCatalogDefault(),
	});
	const cards = await inspectPackages({ remaining });
	const report = {
		generatedAt: new Date().toISOString(),
		...summary,
		missingPackages: cards
			.filter((card) => !card.packagePresent)
			.map((card) => card.resourceId),
		boundary: `Legacy independentCount, hybridCount, remainingCount, counts and cards describe Metal under the configured provider. independentCatalogCount and independentRemaining cover all renderers with independentMaskProvider set to ${summary.independentMaskProvider}, including CPU soft glow and excluding Jianying masks. Cache status comes from catalog metadata. No model readiness or pixel parity is inferred.`,
	};
	const output = resolve(values.output);
	await mkdir(dirname(output), { recursive: true });
	await writeFile(
		output,
		JSON.stringify({ ...report, cards, independentRemaining }, null, 2)
	);
	console.log(JSON.stringify({ ...report, output }, null, 2));
}
