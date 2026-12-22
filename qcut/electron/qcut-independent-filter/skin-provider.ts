import { accessSync, constants, lstatSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { beautyExecutionPaths } from "../model-manager/beauty-runtime-paths.js";
import { managedFeaturePath } from "../model-manager/paths.js";
import type { FilterSkinProvider } from "@qcut/editor-core";

export type { FilterSkinProvider };

const v50Files = ["v50-224x128.onnx", "v50-128x224.onnx"];

export function configuredV50Root({
	environment = process.env,
}: {
	environment?: NodeJS.ProcessEnv;
} = {}) {
	const configured =
		environment.QCUT_FILTER_V50_ROOT ??
		managedFeaturePath({ feature: "filter-v50", environment });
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

export function filterExecutionPaths({
	environment,
}: {
	environment: NodeJS.ProcessEnv;
}) {
	return beautyExecutionPaths({
		environment,
		defaultRuntime: join(
			homedir(),
			"Library/Application Support/QCut/PrivateRuntimes/IndependentBeauty/current"
		),
	});
}

function hasFilterPython({ environment }: { environment: NodeJS.ProcessEnv }) {
	try {
		const { python } = filterExecutionPaths({ environment });
		if (!statSync(python).isFile()) return false;
		accessSync(python, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}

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
				configuredV50Root({ environment }) &&
				hasFilterPython({ environment })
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
