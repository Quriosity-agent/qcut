import { existsSync, lstatSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { artifactName } from "../model-manager/cache.js";
import { packEntries } from "../model-manager/manager.js";
import { managedFeaturePath } from "../model-manager/paths.js";
interface TrackerOptions {
	feature:
		| "filter-scenes"
		| "effect-face"
		| "effect-body"
		| "effect-focus"
		| "effect-detail"
		| "effect-liquify"
		| "effect-mesh"
		| "effect-fitting"
		| "effect-expression"
		| "effect-makeup"
		| "effect-baoman"
		| "effect-cartoon"
		| "effect-aged"
		| "effect-dense-fitting"
		| "effect-depth"
		| "effect-portrait"
		| "effect-head"
		| "effect-avatar";
}
export function trackerFiles({ feature }: TrackerOptions) {
	return packEntries({ feature }).map((entry) => ({
		name: artifactName({ entry }),
		bytes: entry.bytes,
	}));
}
export function managedTrackerRoot({ feature }: TrackerOptions) {
	const root = managedFeaturePath({ feature });
	const dir = lstatSync(root, { throwIfNoEntry: false });
	if (!dir) return;
	if (!dir.isDirectory()) throw new Error("Invalid effect model directory.");
	// The worker verifies the contents before inference. Never mix packs during replacement.
	for (const { name, bytes } of trackerFiles({ feature })) {
		const file = lstatSync(join(root, name));
		if (!file.isFile() || file.size !== bytes)
			throw new Error("Incomplete effect model pack.");
	}
	return root;
}

export function visionFileIdentity({ file }: { file: string }) {
	const entry = lstatSync(file, { bigint: true, throwIfNoEntry: false });
	const info = entry?.isSymbolicLink()
		? statSync(file, { bigint: true, throwIfNoEntry: false })
		: entry;
	return [
		file,
		entry?.ino,
		entry?.ctimeNs,
		info?.dev,
		info?.ino,
		info?.size,
		info?.ctimeNs,
	].join("|");
}

export function trackerScript({
	name,
}: {
	name:
		| "effect_body_worker"
		| "effect_face_worker"
		| "effect_motion_worker"
		| "effect_depth_worker"
		| "effect_segment_worker"
		| "effect_doodle_worker"
		| "effect_head_worker"
		| "effect_orbit_worker";
}) {
	const resources = (process as NodeJS.Process & { resourcesPath?: string })
		.resourcesPath;
	const worker = `independent-beauty/research/${name}.py`;
	return [
		...(resources ? [join(resources, worker)] : []),
		resolve(__dirname, "../../research", worker),
		resolve(__dirname, "../../../research", worker),
	].find((file) => existsSync(file));
}
