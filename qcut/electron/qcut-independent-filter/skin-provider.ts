import { existsSync } from "node:fs";
import { managedFeaturePath } from "../model-manager/paths.js";
import type { FilterSkinProvider } from "@qcut/editor-core";

export type { FilterSkinProvider };

export function filterSkinProvider({
	environment = process.env,
	skinModel,
}: {
	environment?: NodeJS.ProcessEnv;
	skinModel?: "v50";
} = {}): FilterSkinProvider {
	switch (environment.QCUT_FILTER_SKIN_BACKEND) {
		case undefined:
			// Installing v5.0 must not redirect v5.1 filters or override an explicit backend.
			if (
				skinModel === "v50" &&
				!environment.QCUT_FILTER_V50_ROOT &&
				existsSync(managedFeaturePath({ feature: "filter-v50", environment }))
			)
				return "qcut-v50-skin-v1";
			return "jianying-local-skin-v1";
		case "jianying-local":
			return "jianying-local-skin-v1";
		case "independent":
			return "qcut-onnx-skin-v1";
		case "independent-coreml":
			return "qcut-coreml-skin-v1";
		default:
			throw new Error(
				"QCUT_FILTER_SKIN_BACKEND must be independent, independent-coreml or jianying-local."
			);
	}
}

export function countFilterSkinProviders({
	cards,
}: {
	cards: readonly { maskProvider?: FilterSkinProvider }[];
}) {
	let hybridCount = 0;
	let onnxSkinCount = 0;
	for (const { maskProvider } of cards) {
		if (maskProvider === "jianying-local-skin-v1") hybridCount++;
		if (maskProvider && maskProvider !== "jianying-local-skin-v1")
			onnxSkinCount++;
	}
	return {
		independentCount: cards.length - hybridCount,
		hybridCount,
		onnxSkinCount,
	};
}
