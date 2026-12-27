import { lstatSync } from "node:fs";
import { join } from "node:path";
import { visionFileIdentity } from "./tracker-paths.js";

export const panelVertexCount = 311;
export const panelMeshBytes = panelVertexCount * 16;
export interface PanelScene {
	file: string;
	sha256: string;
}

const contourArtifacts = [
	["face-shape-v1.npz", 3098],
	["slimface-mesh-v1.npz", 8200],
	["youtai-v1.npz", 5452],
] as const;
export function panelResources({ root }: { root?: string }) {
	if (!root) return;
	try {
		const files: string[] = [];
		for (const [name, bytes] of contourArtifacts) {
			const file = join(root, name);
			const stat = lstatSync(file, { throwIfNoEntry: false });
			if (!stat?.isFile() || stat.size !== bytes) return;
			files.push(file);
		}
		return files;
	} catch {
		return;
	}
}

export function panelIdentity({
	root,
	scene,
}: {
	root: string;
	scene: PanelScene;
}) {
	const files = panelResources({ root });
	if (!files || !/^[a-f0-9]{64}$/.test(scene.sha256))
		throw new Error("Missing panel contour resources.");
	return [...files, scene.file].map((file) => visionFileIdentity({ file }));
}

export function readPanelContour({
	bytes,
	offset,
	present,
}: {
	bytes: Buffer;
	offset: number;
	present: boolean;
}) {
	const values = bytes.subarray(offset, offset + panelMeshBytes);
	if (
		values.length !== panelMeshBytes ||
		(!present && values.some((v) => v !== 0))
	)
		throw new Error("Invalid panel contour packet.");
	if (!present) return;
	for (let i = 0; i < panelMeshBytes; i += 4) {
		if (!Number.isFinite(values.readFloatLE(i)))
			throw new Error("Non-finite panel contour.");
	}
	return values;
}
