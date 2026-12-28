import path from "node:path";
import { artifactName, install, type ModelEntry } from "./cache.js";
import {
	managedFeaturePath,
	modelCacheRoot,
	type ModelFeature,
} from "./paths.js";
import registry from "./registry.json";
import { downloadAsset } from "./release.js";

interface Model extends ModelEntry {
	format: string;
	group: string;
	label: string;
	status: string;
}
const models: readonly Model[] = registry.models;
const byId = new Map(models.map((model) => [model.id, model]));

export function listModels() {
	return models.map(({ id, label, group, format, status, bytes, sha256 }) => ({
		id,
		label,
		group,
		format,
		status,
		bytes,
		sha256,
	}));
}

function lookup({ id }: { id: string }) {
	const model = byId.get(id);
	if (!model) throw new Error("Unknown model ID");
	return model;
}

export function packEntries({
	feature,
}: {
	feature: ModelFeature;
}): ModelEntry[] {
	switch (feature) {
		case "shot-split":
			return [
				lookup({ id: "onnx-6cb814bb30" }),
				...registry.support.filter(({ id }) => id === "shot-contract"),
			];
		case "body-photo":
			return models.filter(({ member }) =>
				member.startsWith("body-v1-v3/runtime/body-portable/")
			);
		case "effect-fitting":
		case "effect-expression":
		case "effect-dense-fitting":
			return registry.support.filter(({ id }) => id === `${feature}-basis`);
		case "effect-mesh":
			return registry.support.filter(
				({ id }) => id === "effect-mesh-calibration"
			);
		case "effect-liquify":
			return registry.support.filter(
				({ id }) => id === "effect-liquify-topology"
			);
		case "effect-depth":
		case "effect-baoman":
		case "effect-aged":
			return registry.support.filter(({ id }) => id === `${feature}-network`);
		case "effect-makeup":
			return registry.support.filter(({ id }) => id === "effect-cartoon-style");
		case "effect-cartoon":
		case "effect-portrait":
			return registry.support.filter(({ id }) => id.startsWith(`${feature}-`));
		case "effect-matte":
			return [lookup({ id: "onnx-9ae521e617" })];
		case "effect-avatar":
		case "effect-detail":
		case "effect-focus":
		case "effect-body":
			return models.filter(({ group }) => group === feature);
		case "effect-head":
		case "effect-face":
			return [
				...models.filter(({ group }) => group === feature),
				...registry.support.filter(
					({ id }) =>
						id ===
						(feature === "effect-head" ? "effect-head-mean" : "effect-camera")
				),
			];
		case "filter-scenes":
			return [
				lookup({ id: "onnx-1aeb567d9d" }),
				lookup({ id: "onnx-ab9c34c64c" }),
				...registry.support.filter(({ id }) => id === "filter-scenes-presence"),
			];
		case "filter-v51":
			// The other seven integer shapes and the float graph ship in the beauty runtime.
			return [
				"onnx-910a1511e8",
				"onnx-7e45b15e34",
				"onnx-86b6a8f0b4",
				"onnx-b9c1345f30",
				"onnx-4ff92073c7",
				"onnx-b0b63c237a",
				"onnx-d89ea1b619",
				"onnx-1f07d9ce5b",
				"onnx-a1f1b3639c",
				"onnx-08e832d8e2",
			].map((id) => lookup({ id }));
		case "filter-v50":
			return [
				lookup({ id: "onnx-2f31d79c49" }),
				lookup({ id: "onnx-f3e1f52f38" }),
			];
		default:
			throw new Error("Unknown model pack");
	}
}

interface Options {
	signal?: AbortSignal;
	offline?: boolean;
	environment?: NodeJS.ProcessEnv;
	fetchAsset?: typeof downloadAsset;
}

export function modelSource({
	environment = process.env,
	offline = false,
	fetchAsset = downloadAsset,
	signal,
}: Options) {
	const archives = environment.QCUT_MODEL_ARCHIVES?.trim();
	if (archives && !path.isAbsolute(archives))
		throw new Error("QCUT_MODEL_ARCHIVES must be absolute");
	return {
		cache: modelCacheRoot({ environment }),
		archives,
		offline: offline || environment.QCUT_MODEL_OFFLINE === "1",
		fetchAsset,
		signal,
	};
}

export function ensureFeature({
	feature,
	checkOnly,
	...options
}: { feature: ModelFeature; checkOnly?: boolean } & Options) {
	const source = modelSource(options);
	const entries = packEntries({ feature });
	const counts = {
		"shot-split": 2,
		"body-photo": 26,
		"filter-v50": 2,
		"filter-v51": 10,
		"filter-scenes": 3,
		"effect-face": 5,
		"effect-focus": 1,
		"effect-detail": 1,
		"effect-liquify": 1,
		"effect-mesh": 1,
		"effect-fitting": 1,
		"effect-expression": 1,
		"effect-dense-fitting": 1,
		"effect-avatar": 1,
		"effect-head": 2,
		"effect-depth": 1,
		"effect-makeup": 1,
		"effect-baoman": 1,
		"effect-cartoon": 4,
		"effect-aged": 1,
		"effect-portrait": 8,
		"effect-matte": 1,
		"effect-body": 2,
	};
	if (entries.length !== counts[feature])
		throw new Error("Incomplete model pack definition");
	return install({
		root: managedFeaturePath({ feature, environment: options.environment }),
		entries,
		checkOnly,
		assets: registry.assets,
		source,
	});
}

export async function ensureModel({
	id,
	...options
}: { id: string } & Options) {
	const entry = lookup({ id });
	const source = modelSource(options);
	const result = await install({
		root: path.join(source.cache, "models", entry.id, entry.sha256),
		entries: [entry],
		assets: registry.assets,
		source,
	});
	return { ...result, file: path.join(result.root, artifactName({ entry })) };
}
