import type { FilterSkinProvider } from "@qcut/editor-core";

export type { FilterSkinProvider };

export function filterSkinProvider({
	environment = process.env,
}: {
	environment?: NodeJS.ProcessEnv;
} = {}): FilterSkinProvider {
	switch (environment.QCUT_FILTER_SKIN_BACKEND) {
		case undefined:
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
