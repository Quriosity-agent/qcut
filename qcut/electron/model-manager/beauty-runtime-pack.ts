import { createHash } from "node:crypto";
import {
	mkdir,
	mkdtemp,
	open,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import path from "node:path";
import payload from "../beauty-lab-runtime-payload.json";
import { independentBeautyRuntimeProfile } from "../beauty-lab/beauty-lab-runtime-payload.js";
import { INDEPENDENT_BODY_VIDEO_POLICY } from "../beauty-lab/beauty-lab-video-policy.js";
import { sourceFile } from "./cache.js";
import { modelSource } from "./manager.js";

export const beautyRuntimeAsset = {
	tag: "independent-beauty-2026.12.22",
	name: "beauty-runtime-v1.pack",
	bytes: 72827888,
	sha256: "d6b8719ddb222cca39705bcbd2678f0a52fae682bf81044cd63fa607631d2c97",
} as const;

export async function beautyRuntimeProfile({
	engineRoot,
}: {
	engineRoot: string;
}) {
	const manifest = await readFile(
		path.join(engineRoot, "source-manifest.json")
	);
	const { file, bytes, sha256 } = INDEPENDENT_BODY_VIDEO_POLICY;
	const profile = independentBeautyRuntimeProfile({
		sourceManifestSha256: createHash("sha256").update(manifest).digest("hex"),
		requirements: {
			...payload,
			files: [...payload.files, { path: file, bytes, sha256 }],
		},
	});
	if (
		profile.files.reduce((sum, entry) => sum + entry.bytes, 0) !==
		beautyRuntimeAsset.bytes
	)
		throw new Error("Beauty runtime pack and file manifest disagree");
	return profile;
}

// Only the trusted app manifest supplies paths and sizes. The pack has no headers or executable installer.
export async function withBeautyRuntimeSource<T>({
	parent,
	profile,
	environment,
	offline,
	signal,
	install,
}: {
	parent: string;
	profile: Awaited<ReturnType<typeof beautyRuntimeProfile>>;
	environment: NodeJS.ProcessEnv;
	offline: boolean;
	signal: AbortSignal;
	install: (input: { sourceRoot: string }) => Promise<T>;
}) {
	const local = environment.QCUT_BEAUTY_RUNTIME_SOURCE?.trim();
	if (local) {
		if (!path.isAbsolute(local))
			throw new Error("QCUT_BEAUTY_RUNTIME_SOURCE must be absolute");
		return install({ sourceRoot: local });
	}
	const file = await sourceFile({
		asset: beautyRuntimeAsset,
		source: modelSource({ environment, offline, signal }),
	});
	signal.throwIfAborted();
	const sourceRoot = await mkdtemp(path.join(parent, ".payload-"));
	try {
		const handle = await open(file, "r");
		try {
			if ((await handle.stat()).size !== beautyRuntimeAsset.bytes)
				throw new Error("Beauty pack size mismatch");
			let index = 0;
			const queue = profile.files.map((entry) => ({ ...entry, offset: 0 }));
			let offset = 0;
			for (const entry of queue) {
				entry.offset = offset;
				offset += entry.bytes;
			}
			async function extractNext(): Promise<void> {
				signal.throwIfAborted();
				const entry = queue[index++];
				if (!entry) return;
				const data = Buffer.alloc(entry.bytes);
				async function fill({ offset }: { offset: number }): Promise<void> {
					signal.throwIfAborted();
					if (offset === data.length) return;
					const { bytesRead } = await handle.read(
						data,
						offset,
						data.length - offset,
						entry.offset + offset
					);
					if (bytesRead === 0)
						throw new Error(
							"Unexpected end of beauty runtime pack: " + entry.path
						);
					return fill({ offset: offset + bytesRead });
				}
				await fill({ offset: 0 });
				if (createHash("sha256").update(data).digest("hex") !== entry.sha256)
					throw new Error("Invalid beauty runtime file: " + entry.path);
				const target = path.join(sourceRoot, entry.path);
				await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
				await writeFile(target, data, { flag: "wx", mode: 0o600 });
				return extractNext();
			}
			const workers = await Promise.allSettled(
				Array.from({ length: 4 }, () => extractNext())
			);
			for (const result of workers)
				if (result.status === "rejected") throw result.reason;
		} finally {
			await handle.close();
		}
		return await install({ sourceRoot });
	} finally {
		await rm(sourceRoot, { recursive: true, force: true });
	}
}
