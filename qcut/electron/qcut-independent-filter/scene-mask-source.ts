import { accessSync, constants, lstatSync, statSync } from "node:fs";
import { join } from "node:path";
import { managedFeaturePath } from "../model-manager/paths.js";
import { filterExecutionPaths } from "./skin-provider.js";
import { startSkinWorker } from "./independent-skin-mask.js";
import {
	createSequencedSkinMaskSource,
	type SkinMaskSource,
} from "./skin-mask-source.js";

export function createSceneMaskSource({
	kind,
	short,
}:
	| { kind: "portrait"; short: 192 | 360 }
	| { kind: "sky"; short: 320 }): SkinMaskSource {
	return createSequencedSkinMaskSource({
		async open() {
			return startSkinWorker({ backend: kind, short });
		},
	});
}

export function portraitModelAvailable({
	environment = process.env,
}: {
	environment?: NodeJS.ProcessEnv;
} = {}) {
	try {
		const root = managedFeaturePath({ feature: "filter-scenes", environment });
		const { python } = filterExecutionPaths({ environment });
		const model = lstatSync(join(root, "portrait-v15.onnx"));
		if (!model.isFile() || model.size !== 830131 || !statSync(python).isFile())
			return false;
		accessSync(python, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}
