import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { independentGraphPackageRoot } from "./graph-data.js";
import { HYBRID_DUAL_PROFILES } from "./graph-profiles-dual.js";
import type { IndependentGraphProfile } from "./graph-profiles.js";

// These packages pin tt_skin_seg_v5.0. Its measured mask differs from the
// independent network even at identical input size and sampling coordinates.
const legacyModels = new Set([
	"7131366613823114503",
	"7131347316111314189",
	"7166470141494955297",
	"7131513310733765918",
	"7131655685321821477",
	"7131322091839753502",
	"7131539023817936158",
	"7156647258342034702",
	"7168097661160131879",
	"7148844086869396743",
]);

export function supportsIndependentSkin({
	resourceId,
}: {
	resourceId: string;
}) {
	return (
		!legacyModels.has(resourceId) &&
		HYBRID_DUAL_PROFILES.some((p) => p.resourceId === resourceId)
	);
}

export function skinBlitWidth({ config }: { config: unknown }): 128 | 360 {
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
		skin[0].config?.keyMaps?.pathParam?.skin_seg_model_key ||
		blits.length !== 1
	)
		throw new Error("Unsupported skin filter model or graph.");
	const size = blits[0].config?.size;
	if (size?.width === 128 && size.height === 224) return 128;
	if (size?.width === 360 && size.height === 640) return 360;
	throw new Error("Unknown skin filter scaling profile.");
}

export async function resolveSkinBlit({
	profile,
}: {
	profile: IndependentGraphProfile;
}) {
	if (!profile.dualLut || !supportsIndependentSkin(profile))
		throw new Error("No independent skin model for this filter.");
	const root = await independentGraphPackageRoot({ profile });
	const config: unknown = JSON.parse(
		await readFile(join(root, "algorithmConfig.json"), "utf8")
	);
	return skinBlitWidth({ config });
}
