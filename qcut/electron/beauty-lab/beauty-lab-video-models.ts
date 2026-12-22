import { createHash } from "node:crypto";
import { lstat } from "node:fs/promises";
import path from "node:path";
import { artifactName } from "../model-manager/cache.js";
import { ensureFeature, packEntries } from "../model-manager/manager.js";
import { managedFeaturePath } from "../model-manager/paths.js";

const feature = "body-photo";

export function createVideoSkeletonResolver({
	environment,
}: {
	environment: NodeJS.ProcessEnv;
}) {
	const entries = packEntries({ feature });
	const digest = createHash("sha256")
		.update(JSON.stringify(entries.map(({ sha256 }) => sha256)))
		.digest("hex");
	let verified: string | undefined;

	async function managedPackAvailable() {
		const root = managedFeaturePath({ feature, environment });
		const folder = await lstat(root, { bigint: true }).catch(
			(error: NodeJS.ErrnoException) => {
				if (error.code === "ENOENT") return;
				throw error;
			}
		);
		if (!folder) {
			verified = undefined;
			return false;
		}
		if (!folder.isDirectory())
			throw new Error("Invalid video skeleton directory");

		// Revalidate changed packs before a frame cache hit. Inference also hashes
		// the exact bytes it consumes, including when a session is already warm.
		const files = await Promise.all(
			entries.map(async (entry) => {
				const file = path.join(root, artifactName({ entry }));
				const info = await lstat(file, { bigint: true });
				if (!info.isFile() || info.size !== BigInt(entry.bytes))
					throw new Error("Invalid video skeleton model");
				return info;
			})
		);
		const stamp = [
			root,
			...[folder, ...files].map(({ dev, ino, ctimeNs, mtimeNs }) =>
				[dev, ino, ctimeNs, mtimeNs].join(":")
			),
		].join("\0");
		if (stamp !== verified) {
			await ensureFeature({
				feature,
				environment,
				checkOnly: true,
				offline: true,
			});
			verified = stamp;
		}
		return true;
	}

	return async function resolveCPU({ engineSha256 }: { engineSha256: string }) {
		const backend = environment.QCUT_BODY_SKELETON_BACKEND;
		if (
			backend !== undefined &&
			backend !== "numpy" &&
			backend !== "onnx-exact"
		)
			throw new Error("Invalid body skeleton backend");
		const managedSkeleton =
			backend === undefined && (await managedPackAvailable());
		const identity = managedSkeleton
			? `portable-onnx:${digest}`
			: (backend ?? "numpy");
		return {
			managedSkeleton,
			engineSha256: createHash("sha256")
				.update(engineSha256)
				.update("\0")
				.update(identity)
				.digest("hex"),
		};
	};
}
