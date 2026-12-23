import { accessSync, constants, lstatSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import payload from "../beauty-lab-runtime-payload.json";
import {
	beautyExecutionPaths,
	installedBeautyRoot,
} from "../model-manager/beauty-runtime-paths.js";
import { artifactName } from "../model-manager/cache.js";
import { packEntries } from "../model-manager/manager.js";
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

const skinInputs = payload.files.filter(
	({ path }) =>
		path.startsWith("research/skin-mask-integer-") ||
		path === "research/skin-seg-224x128.onnx"
);

// Discovery has no source dimensions, so it must support every worker shape.
const filterShapes = packEntries({ feature: "filter-v51" }).map((entry) => ({
	path: artifactName({ entry }),
	bytes: entry.bytes,
}));

function hasInputs({
	root,
	inputs,
}: {
	root: string;
	inputs: readonly { path: string; bytes: number }[];
}) {
	return inputs.every(({ path, bytes }) => {
		const file = lstatSync(join(root, path));
		return file.isFile() && file.size === bytes;
	});
}

function hasManagedSkinRuntime({
	environment,
}: {
	environment: NodeJS.ProcessEnv;
}) {
	if (
		environment.QCUT_INDEPENDENT_BEAUTY_RUNTIME ||
		environment.QCUT_INDEPENDENT_BEAUTY_PYTHON
	)
		return false;
	try {
		const root = installedBeautyRoot({ environment });
		if (!root || !hasFilterPython({ environment })) return false;
		// Model Manager checks full digests on install. The worker checks the exact bytes consumed.
		return (
			hasInputs({ root, inputs: skinInputs }) &&
			hasInputs({
				root: managedFeaturePath({ feature: "filter-v51", environment }),
				inputs: filterShapes,
			})
		);
	} catch {
		return false;
	}
}

export function filterSkinProvider({
	environment = process.env,
	skinModel,
	platform = process.platform,
}: {
	environment?: NodeJS.ProcessEnv;
	skinModel?: "v50";
	platform?: NodeJS.Platform;
} = {}): FilterSkinProvider | undefined {
	switch (environment.QCUT_FILTER_SKIN_BACKEND) {
		case undefined:
			if (skinModel !== "v50") {
				if (platform !== "darwin" || !hasManagedSkinRuntime({ environment }))
					return undefined;
				return "qcut-coreml-skin-v1";
			}
			if (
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
