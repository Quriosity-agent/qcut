import { managedFeaturePath } from "../model-manager/paths.js";
import { lstatSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { independentGraphPackageRoot } from "./graph-data.js";
import { HYBRID_DUAL_PROFILES } from "./graph-profiles-dual.js";
import type { IndependentGraphProfile } from "./graph-profiles.js";
import { COREML_DUAL_PROFILES } from "./graph-profiles-dual-coreml.js";
import { DUAL_CORNER_PROFILES } from "./graph-profiles-dual-corner.js";
import {
	filterSkinProvider,
	type FilterSkinProvider,
} from "./skin-provider.js";

const coremlOnly = new Set(
	[...DUAL_CORNER_PROFILES, ...COREML_DUAL_PROFILES].map(
		({ resourceId }) => resourceId
	)
);
const v50Files = ["v50-224x128.onnx", "v50-128x224.onnx"];

export function configuredV50Root() {
	const configured =
		process.env.QCUT_FILTER_V50_ROOT ??
		managedFeaturePath({ feature: "filter-v50" });
	if (!configured?.trim()) return undefined;
	const root = resolve(configured);
	try {
		for (const file of v50Files) {
			const stat = lstatSync(join(root, file));
			// Python checks the full digest of the bytes it loads.
			if (!stat.isFile() || stat.size !== 2_100_807) return undefined;
		}
		return root;
	} catch {
		return undefined;
	}
}

interface SkinIdentity {
	resourceId: string;
	version?: string;
}

export function skinProfileProvider({
	resourceId,
	version,
	maskProvider: override,
}: SkinIdentity & { maskProvider?: FilterSkinProvider }):
	| FilterSkinProvider
	| undefined {
	const canonical = HYBRID_DUAL_PROFILES.find(
		(profile) =>
			profile.resourceId === resourceId &&
			(version === undefined || profile.version === version)
	);
	if (!canonical?.dualLut) return undefined;
	const maskProvider =
		override ?? filterSkinProvider({ skinModel: canonical.dualLut.skinModel });
	if (coremlOnly.has(resourceId) && maskProvider !== "qcut-coreml-skin-v1")
		return undefined;
	if (canonical.dualLut.skinModel === "v50" && !version) return undefined;
	if (maskProvider === "jianying-local-skin-v1") return maskProvider;
	if (canonical.dualLut.skinModel === "v50")
		return configuredV50Root() ? "qcut-v50-skin-v1" : undefined;
	return maskProvider === "qcut-v50-skin-v1" ? undefined : maskProvider;
}

export function supportsIndependentSkin({ resourceId, version }: SkinIdentity) {
	// The Core ML selection includes all supported v5.1 profiles.
	return Boolean(
		skinProfileProvider({
			resourceId,
			version,
			maskProvider: "qcut-coreml-skin-v1",
		})
	);
}

export function skinBlitWidth({
	config,
	skinModel,
}: {
	config: unknown;
	skinModel?: "v50";
}): 128 | 360 {
	if (
		!config ||
		typeof config !== "object" ||
		!("nodes" in config) ||
		!Array.isArray(config.nodes)
	)
		throw new Error("Missing skin filter algorithm graph.");
	const blits = config.nodes.filter(
		(node) => node?.type === "blit" || node?.type === "texture_blit"
	);
	const skin = config.nodes.filter((node) => node?.type === "skin_seg");
	if (
		skin.length !== 1 ||
		skin[0].config?.keyMaps?.pathParam?.skin_seg_model_key !==
			(skinModel === "v50" ? "tt_skin_seg_v5.0.model" : undefined) ||
		blits.length !== 1
	)
		throw new Error("Unsupported skin filter model or graph.");
	const size = blits[0].config?.size;
	if (skinModel === "v50" && blits[0].type !== "blit")
		throw new Error("Unsupported v5.0 skin filter blit.");
	if (!skinModel && size?.width === 128 && size.height === 224) return 128;
	if (size?.width === 360 && size.height === 640) return 360;
	throw new Error("Unknown skin filter scaling profile.");
}

export async function resolveSkinBlit({
	profile,
}: {
	profile: IndependentGraphProfile;
}) {
	const provider = skinProfileProvider(profile);
	if (!profile.dualLut || !provider || provider === "jianying-local-skin-v1")
		throw new Error("No independent skin model for this filter.");
	const root = await independentGraphPackageRoot({ profile });
	const config: unknown = JSON.parse(
		await readFile(join(root, "algorithmConfig.json"), "utf8")
	);
	return skinBlitWidth({
		config,
		skinModel: provider === "qcut-v50-skin-v1" ? "v50" : undefined,
	});
}
