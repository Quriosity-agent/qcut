import { portraitModelAvailable } from "./scene-mask-source.js";
import { dirname } from "node:path";
import { mapWithConcurrency } from "../lib/map-with-concurrency.js";
import type {
	JianyingFilterCatalogCard,
	JianyingFilterCatalogExport,
} from "../jianying-filter/jianying-filter-catalog-export.js";
import { inspectJianyingFilterPackages } from "../jianying-filter/jianying-filter-package-inspector.js";
import { tiledReferencesFromPackages } from "../jianying-filter/jianying-filter-lab-catalog.js";
import {
	jianyingFilterCacheRoots,
	listJianyingLutReferences,
	loadJianyingLut,
} from "../native-pipeline/filters/filter-lab-lut.js";
import { loadTiledLutCube } from "../native-pipeline/filters/filter-lab-tiled-lut.js";
import {
	QCUT_FOG_RESOURCE,
	QCUT_FOG_VERSION,
	type IndependentFilterIdentity,
} from "./contract.js";
import { validateIndependentCube, type IndependentCube } from "./lut-data.js";
import {
	independentGraphPackageRoot,
	supportsIndependentGraph,
} from "./graph-data.js";
import {
	findIndependentGraphProfile,
	INDEPENDENT_GRAPH_PROFILES,
	type IndependentGraphProfile,
} from "./graph-profiles.js";
import { isSoftGlowIdentity } from "./soft-glow-contract.js";
import {
	filterSkinProvider,
	type FilterSkinProvider,
} from "./skin-provider.js";
import {
	configuredV50Root,
	resolveSkinBlit,
	skinProfileProvider,
} from "./skin-profile.js";

export function supportsFilterSkin({
	maskProvider,
	resourceId,
	version,
}: {
	maskProvider: FilterSkinProvider;
	resourceId: string;
	version?: string;
}) {
	return Boolean(skinProfileProvider({ maskProvider, resourceId, version }));
}

export function supportsIndependentLut({
	card,
}: {
	card: JianyingFilterCatalogCard;
}) {
	if (
		!card.available ||
		card.cacheStatus !== "cached" ||
		!card.version ||
		card.lutCount !== 1
	)
		return false;
	if (
		card.sdkModel ||
		card.requirements?.some((requirement) => requirement !== "blit")
	)
		return false;
	if (card.implementation === "single-lut") return true;
	return (
		card.implementation === "shader" &&
		card.tiledRendererKind === "tiled-lut-8x8" &&
		!card.multiPassKind
	);
}

export function selectIndependentCatalog({
	catalog,
	maskProvider: override,
	portraitReady = portraitModelAvailable(),
	v50MaskProvider = override ?? filterSkinProvider({ skinModel: "v50" }),
}: {
	catalog: JianyingFilterCatalogExport;
	maskProvider?: FilterSkinProvider;
	portraitReady?: boolean;
	v50MaskProvider?: FilterSkinProvider;
}): JianyingFilterCatalogExport {
	const maskProvider = override ?? filterSkinProvider();
	const fog: JianyingFilterCatalogCard = {
		resourceId: QCUT_FOG_RESOURCE,
		version: QCUT_FOG_VERSION,
		title: "迷雾 / Fog",
		categories: ["多 Pass"],
		implementation: "shader",
		cacheStatus: "cached",
		available: true,
		verification: "unverified",
		lutCount: 1,
		independentKind: "fog",
	};
	const cards = [
		fog,
		...catalog.cards.filter(
			(card) =>
				card.resourceId !== QCUT_FOG_RESOURCE &&
				(supportsIndependentLut({ card }) ||
					supportsIndependentGraph({ card }) ||
					(card.cacheStatus === "cached" &&
						isSoftGlowIdentity({
							resourceId: card.resourceId,
							version: card.version ?? "",
						})))
		),
	].flatMap((card) => {
		const profile = findIndependentGraphProfile({
			identity: { resourceId: card.resourceId, version: card.version! },
		});
		if (
			!portraitReady &&
			(profile?.kind === "portrait-dual-lut" || profile?.kind === "polarizer")
		)
			return [];
		if (profile?.dualLut && !profile.dualLut.skinModel && !maskProvider)
			return [];
		const selectedProvider = profile?.dualLut
			? skinProfileProvider({
					...profile,
					maskProvider:
						profile.dualLut.skinModel === "v50"
							? v50MaskProvider
							: maskProvider,
				})
			: undefined;
		if (profile?.dualLut && !selectedProvider) return [];
		return {
			...card,
			...(isSoftGlowIdentity({
				resourceId: card.resourceId,
				version: card.version ?? "",
			})
				? { available: true }
				: {}),
			...(selectedProvider ? { maskProvider: selectedProvider } : {}),
			verification: "unverified" as const,
			independentKind: isSoftGlowIdentity({
				resourceId: card.resourceId,
				version: card.version ?? "",
			})
				? ("cinematic-soft-glow" as const)
				: (card.independentKind ?? profile?.kind ?? ("lut" as const)),
		};
	});
	return { count: cards.length, cards };
}

async function exportCatalog(): Promise<JianyingFilterCatalogExport> {
	const specifier = "../jianying-filter/jianying-filter-catalog-export.js";
	const exporter = (await import(
		specifier
	)) as typeof import("../jianying-filter/jianying-filter-catalog-export.js");
	return exporter.exportJianyingFilterCatalog();
}

function portableMetadata({
	profile,
	includeV50,
}: {
	profile: IndependentGraphProfile;
	includeV50: boolean;
}):
	| Pick<
			JianyingFilterCatalogCard,
			"implementation" | "requirements" | "lutCount"
	  >
	| undefined {
	if (profile.kind === "portrait-dual-lut")
		return {
			implementation: "shader",
			lutCount: 0,
			requirements: ["blit", "matting"],
		};
	if (profile.dualLut?.emptySaliency)
		return {
			implementation: "face-ai",
			lutCount: 0,
			requirements: [
				"blit",
				"matting",
				"scene_recognition",
				"script",
				"skin_seg",
			],
		};
	if (profile.kind === "polarizer")
		return {
			implementation: "shader",
			lutCount: 0,
			requirements: ["blit", "matting", "sky_seg"],
		};
	if (profile.kind === "paradise-film")
		return { implementation: "shader", lutCount: 0, requirements: ["blit"] };
	if (profile.kind === "steam-sequence" || profile.kind === "vinyl-grain")
		return { implementation: "shader", lutCount: 0 };
	if (profile.kind === "atmospheric-blur")
		return {
			implementation: "face-ai",
			requirements: ["blit", "skin_seg"],
			lutCount: 0,
		};
	if (profile.kind === "paper-soft-light" || profile.kind === "vintage-detail")
		return {
			implementation: "dual-lut",
			requirements: ["blit", "skin_seg"],
			lutCount: 2,
		};
	if (includeV50 && profile.dualLut?.skinModel === "v50")
		return {
			implementation: "face-ai",
			requirements: ["blit", "face", "skin_seg"],
			lutCount: 0,
		};
}

// PNG and 3DL packages can lack both SDK metadata and an indexable .vf or .cube.
async function includeLocalGraphPackages({
	catalog,
	includeV50,
}: {
	catalog: JianyingFilterCatalogExport;
	includeV50: boolean;
}) {
	const known = new Set(catalog.cards.map(({ resourceId }) => resourceId));
	const items = INDEPENDENT_GRAPH_PROFILES.flatMap((profile) => {
		if (known.has(profile.resourceId)) return [];
		const metadata = portableMetadata({ profile, includeV50 });
		return metadata ? [{ profile, metadata }] : [];
	});
	const verified = await mapWithConcurrency({
		items,
		limit: 2,
		async task({
			item: { profile, metadata },
		}): Promise<JianyingFilterCatalogCard[]> {
			try {
				if (profile.dualLut) await resolveSkinBlit({ profile });
				else await independentGraphPackageRoot({ profile });
			} catch {
				return [];
			}
			const { resourceId, version, title } = profile;
			return [
				{
					resourceId,
					version,
					title,
					categories: [],
					...metadata,
					cacheStatus: "cached",
					available: true,
					verification: "unverified",
				},
			];
		},
	});
	const cards = [...catalog.cards, ...verified.flat()];
	return { count: cards.length, cards };
}

let cached:
	| {
			maskProvider?: FilterSkinProvider;
			v50MaskProvider?: FilterSkinProvider;
			v50Root?: string;
			portraitReady: boolean;
			packageRoots?: string;
			expires: number;
			result: Promise<JianyingFilterCatalogExport>;
	  }
	| undefined;
export function listIndependentFilters({
	refresh = false,
	exporter = exportCatalog,
}: {
	refresh?: boolean;
	exporter?: () => Promise<JianyingFilterCatalogExport>;
} = {}) {
	const maskProvider = filterSkinProvider();
	const v50MaskProvider = filterSkinProvider({ skinModel: "v50" });
	const v50Root =
		v50MaskProvider === "jianying-local-skin-v1"
			? undefined
			: configuredV50Root();
	const portraitReady = portraitModelAvailable();
	const packageRoots = JSON.stringify(jianyingFilterCacheRoots());
	if (
		refresh ||
		!cached ||
		cached.maskProvider !== maskProvider ||
		cached.v50MaskProvider !== v50MaskProvider ||
		cached.v50Root !== v50Root ||
		cached.portraitReady !== portraitReady ||
		cached.packageRoots !== packageRoots ||
		Date.now() >= cached.expires
	) {
		const result = exporter()
			.then((catalog) =>
				includeLocalGraphPackages({ catalog, includeV50: Boolean(v50Root) })
			)
			.then((catalog) =>
				selectIndependentCatalog({
					catalog,
					maskProvider,
					v50MaskProvider,
					portraitReady,
				})
			)
			.catch((error) => {
				if (cached?.result === result) cached = undefined;
				throw error;
			});
		cached = {
			portraitReady,
			maskProvider,
			v50MaskProvider,
			v50Root,
			packageRoots,
			result,
			expires: Date.now() + 60_000,
		};
	}
	return cached.result;
}

export function parseIndependentIdentity({
	request,
}: {
	request: unknown;
}): IndependentFilterIdentity {
	if (
		!request ||
		typeof request !== "object" ||
		!("resourceId" in request) ||
		!("version" in request) ||
		typeof request.resourceId !== "string" ||
		!/^\d{1,30}$/.test(request.resourceId) ||
		typeof request.version !== "string" ||
		!/^[a-f0-9]{32}$/i.test(request.version)
	) {
		throw new Error(
			"Independent filter requires an exact resource ID and version."
		);
	}
	return { resourceId: request.resourceId, version: request.version };
}

export async function loadIndependentCube({
	card,
}: {
	card: JianyingFilterCatalogCard;
}): Promise<IndependentCube> {
	if (!supportsIndependentLut({ card }))
		throw new Error("This card is not a supported independent LUT.");
	const references = (await listJianyingLutReferences()).filter(
		(reference) =>
			reference.resourceId === card.resourceId &&
			reference.version === card.version &&
			reference.size <= 65
	);
	const cacheRoots = [...new Set(jianyingFilterCacheRoots().map(dirname))];
	const packages = await inspectJianyingFilterPackages({
		filters: [card],
		references,
		cacheRoots,
	});
	const summary = packages.get(card.resourceId);
	if (
		!summary ||
		summary.cacheStatus !== "cached" ||
		summary.multiPassRenderer ||
		summary.dualRenderer ||
		summary.nativePortraitRenderer ||
		summary.nativeFaceRegionRenderer ||
		summary.implementation === "face-ai"
	) {
		throw new Error(
			"Filter package changed or requires a non-LUT renderer. Refresh the catalog."
		);
	}
	const tiled = [
		...tiledReferencesFromPackages({ packages, cacheRoots }).values(),
	].filter((reference) => reference.version === card.version);
	const candidates = tiled.length ? tiled : references;
	if (candidates.length !== 1 || candidates[0].role !== "single")
		throw new Error("Expected exactly one version-matched, single LUT.");
	const reference = candidates[0];
	const cube = tiled.length
		? await loadTiledLutCube({ filePath: reference.filePath })
		: (await loadJianyingLut({ reference }))?.cube;
	if (!cube) throw new Error("Local LUT could not be decoded.");
	return validateIndependentCube({ cube });
}
