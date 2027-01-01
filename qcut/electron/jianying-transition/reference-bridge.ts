import { statSync } from "node:fs";
import path from "node:path";
import { jianyingModelDirectory } from "../jianying-effect/model-directory.js";
import { MEDIA_CATALOG } from "../native-pipeline/transitions/independent-catalog.js";
import {
	bridgeAdvertises,
	JIANYING_TRANSITION_FINISH_CAPABILITY,
	resolveJianyingTransitionBridge,
} from "./bridge-resolver.js";

const camera = MEDIA_CATALOG.find(({ id }) => id === "seq-camera-flash");
const thermal = MEDIA_CATALOG.find(({ id }) => id === "seq-thermal");

export function referenceRevision({
	presetId,
	packageHash,
	platform = process.platform,
	arch = process.arch,
}: {
	presetId: string;
	packageHash?: string;
	platform?: NodeJS.Platform;
	arch?: string;
}) {
	if (process.env.QCUT_JIANYING_TRANSITION_RAW === "1") return;
	if (
		camera &&
		camera.nativeId === presetId &&
		camera.packageHash === packageHash
	) {
		return "transition-models";
	}
	if (
		platform === "darwin" &&
		arch === "arm64" &&
		thermal &&
		thermal.nativeId === presetId &&
		thermal.packageHash === packageHash
	) {
		return "transition-etc2";
	}
}

function cameraModels({ runtimeRoot }: { runtimeRoot?: string }) {
	const configured = jianyingModelDirectory();
	if (process.env.QCUT_JIANYING_EFFECT_MODEL_ROOT || !runtimeRoot) {
		return configured;
	}
	const roots = ["user-cache", "app-bundle"]
		.map((folder) => path.join(runtimeRoot, "Models", folder))
		.filter((dir) => {
			try {
				return statSync(dir).isDirectory();
			} catch {
				return false;
			}
		});
	return roots.length ? roots.join(path.delimiter) : configured;
}

interface ReferenceRequest {
	transition: { id: string; metadataMd5: string };
	runtimeRoot?: string;
}

export function transitionBridgeEnvironment({
	transition,
	runtimeRoot,
}: ReferenceRequest): NodeJS.ProcessEnv {
	// Supplying a finder switches Swing into algorithm mode. Other packages
	// must not inherit either mode from the parent process.
	const {
		JY_MODEL_DIRECTORY: _models,
		JY_TRANSITION_TEXTURE_MODE: _textures,
		...env
	} = process.env;
	const revision = referenceRevision({
		presetId: transition.id,
		packageHash: transition.metadataMd5,
	});
	if (revision === "transition-models") {
		const models = cameraModels({ runtimeRoot });
		if (models) env.JY_MODEL_DIRECTORY = models;
	}
	if (revision === "transition-etc2") {
		env.JY_TRANSITION_TEXTURE_MODE = "thermal-etc2";
	}
	return env;
}

export async function referenceCommand({
	bridgePath,
	env,
}: {
	bridgePath: string;
	env: NodeJS.ProcessEnv;
}) {
	const capability = env.JY_MODEL_DIRECTORY
		? "transition-models"
		: env.JY_TRANSITION_TEXTURE_MODE && "transition-etc2";
	if (!capability) return bridgePath;
	const tokens = [
		"transition-video",
		JIANYING_TRANSITION_FINISH_CAPABILITY,
		capability,
	];
	if (await bridgeAdvertises({ bridgePath, tokens })) return bridgePath;
	const candidate = await resolveJianyingTransitionBridge({
		requiredMode: "transition-video",
		requiredCapability: capability,
	});
	if (candidate && (await bridgeAdvertises({ bridgePath: candidate, tokens })))
		return candidate;
	throw new Error(`当前原生转场工具缺少 ${capability}，请更新本机转场运行时。`);
}
