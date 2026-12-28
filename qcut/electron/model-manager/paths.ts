import { homedir } from "node:os";
import path from "node:path";

const versions = {
	"shot-split": "2026.12.22",
	"body-photo": "2026.12.22",
	"filter-v50": "v5.0.0",
	"filter-v51": "v5.1.0",
	"filter-scenes": "v1.0.0",
	"effect-face": "v1.0.0",
	"effect-body": "v1.0.0",
	"effect-focus": "v1.0.0",
	"effect-detail": "v1.0.0",
	"effect-liquify": "v1.0.0",
	"effect-mesh": "v1.0.0",
	"effect-fitting": "v1.0.0",
	"effect-expression": "v1.0.0",
	"effect-dense-fitting": "v1.0.0",
	"effect-avatar": "v1.0.0",
	"effect-head": "v1.0.0",
	"effect-depth": "v1.0.0",
	"effect-portrait": "v1.0.0",
	"effect-makeup": "v1.0.0",
	"effect-baoman": "v1.0.0",
	"effect-cartoon": "v1.0.0",
	"effect-aged": "v1.0.0",
	"effect-matte": "v1.0.0",
} as const;

export type ModelFeature = keyof typeof versions;
export const modelFeatures = Object.keys(versions) as ModelFeature[];

export function needsBeautyRuntime({ feature }: { feature: string }) {
	return (
		feature === "filter-scenes" ||
		feature === "filter-v51" ||
		feature === "effect-face" ||
		feature === "effect-focus" ||
		feature === "effect-detail" ||
		feature === "effect-liquify" ||
		feature === "effect-mesh" ||
		feature === "effect-fitting" ||
		feature === "effect-expression" ||
		feature === "effect-dense-fitting" ||
		feature === "effect-avatar" ||
		feature === "effect-head" ||
		feature === "effect-depth" ||
		feature === "effect-makeup" ||
		feature === "effect-baoman" ||
		feature === "effect-cartoon" ||
		feature === "effect-aged" ||
		feature === "effect-portrait" ||
		feature === "effect-matte" ||
		feature === "effect-body"
	);
}

export function includesModelPack({
	selected,
	feature,
}: {
	selected: string;
	feature: ModelFeature | "beauty-runtime";
}): boolean {
	if (feature === selected) return true;
	if (feature === "beauty-runtime")
		return needsBeautyRuntime({ feature: selected });
	if (
		selected === "effect-mesh" ||
		selected === "effect-fitting" ||
		selected === "effect-expression" ||
		selected === "effect-dense-fitting" ||
		selected === "effect-depth"
	)
		return (
			feature === "effect-face" ||
			feature === "effect-detail" ||
			((selected === "effect-fitting" || selected === "effect-expression") &&
				feature === "effect-mesh") ||
			(selected === "effect-depth" && feature === "filter-scenes")
		);
	if (
		selected === "effect-avatar" ||
		selected === "effect-head" ||
		selected === "effect-detail" ||
		selected === "effect-liquify"
	)
		return feature === "effect-face";
	if (selected === "effect-makeup")
		return (
			feature === "effect-fitting" ||
			includesModelPack({ selected: "effect-baoman", feature })
		);
	if (
		selected === "effect-baoman" ||
		selected === "effect-cartoon" ||
		selected === "effect-aged"
	)
		return (
			(selected === "effect-baoman" && feature === "effect-makeup") ||
			feature === "effect-head" ||
			feature === "effect-liquify" ||
			includesModelPack({ selected: "effect-expression", feature })
		);
	if (selected === "effect-portrait")
		return (
			feature === "effect-body" ||
			feature === "effect-face" ||
			feature === "filter-scenes"
		);
	return selected === "effect-body" && feature === "filter-scenes";
}

export function modelCacheRoot({
	environment = process.env,
}: {
	environment?: NodeJS.ProcessEnv;
} = {}) {
	const override = environment.QCUT_MODEL_CACHE?.trim();
	if (override) {
		if (!path.isAbsolute(override))
			throw new Error("QCUT_MODEL_CACHE must be absolute");
		return path.resolve(override);
	}
	const home = homedir();
	if (process.platform === "darwin")
		return path.join(
			home,
			"Library",
			"Application Support",
			"QCut",
			"PrivateRuntimes",
			"Models"
		);
	if (process.platform === "win32")
		return path.join(
			environment.LOCALAPPDATA || path.join(home, "AppData", "Local"),
			"QCut",
			"Models"
		);
	return path.join(
		environment.XDG_DATA_HOME || path.join(home, ".local", "share"),
		"qcut",
		"models"
	);
}

export function managedFeaturePath({
	feature,
	environment,
}: {
	feature: ModelFeature;
	environment?: NodeJS.ProcessEnv;
}) {
	if (!Object.hasOwn(versions, feature)) throw new Error("Unknown model pack");
	return path.join(
		modelCacheRoot({ environment }),
		"packs",
		feature,
		versions[feature]
	);
}
