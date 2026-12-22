import { createHash } from "node:crypto";
import path from "node:path";
import { beautyExecutionPaths } from "../model-manager/beauty-runtime-paths.js";
import { createLiveBeautyProvider } from "./beauty-lab-live-runtime.js";
import { createBeautyLabIndependentProvider } from "./beauty-lab-independent.js";
import { createIndependentSequenceFrameRenderer } from "./beauty-lab-independent-body-video.js";
import { createIndependentFrameCache } from "./beauty-lab-independent-frame-cache.js";
import {
	createIndependentFrameRenderer,
	independentEngineSha256,
} from "./beauty-lab-independent-frames.js";
import { createIndependentRenderQueue } from "./beauty-lab-independent-queue.js";
import { createVideoSkeletonResolver } from "./beauty-lab-video-models.js";

/**
 * Builds the independent engine once for Beauty Lab and the timeline: both
 * share one render queue, and timeline frames also go through the disk cache.
 * Body-video frames share that cache and keep their session checkpoints
 * beside it.
 */
export function createIndependentBeautyServices({
	sourceRoot,
	isPackaged,
	resourcesPath,
	userDataPath,
	environment,
}: {
	sourceRoot: string;
	isPackaged: boolean;
	resourcesPath: string;
	userDataPath: string;
	environment: Record<string, string | undefined>;
}) {
	const engineRoot = isPackaged
		? path.join(resourcesPath, "independent-beauty")
		: path.join(sourceRoot, "research/independent-beauty");
	const installedRuntime = path.join(
		userDataPath,
		"PrivateRuntimes/IndependentBeauty/current"
	);
	const sessionsDirectory = path.join(
		userDataPath,
		"Cache",
		"independent-beauty-sessions"
	);
	const provider = createLiveBeautyProvider({
		resolve: () =>
			beautyExecutionPaths({
				environment,
				defaultRuntime: isPackaged
					? installedRuntime
					: path.join(engineRoot, "runtime"),
				defaultPython: isPackaged
					? path.join(installedRuntime, ".venv/bin/python")
					: path.join(engineRoot, "research/.venv/bin/python"),
			}),
		create: ({ runtimeRoot, python }) =>
			createBeautyLabIndependentProvider({
				environment,
				engineRoot,
				sessionsDirectory,
				runtimeRoot,
				python,
			}),
	});
	const independentProvider = createIndependentRenderQueue({ provider });
	const cache = createIndependentFrameCache({
		directory: path.join(userDataPath, "Cache", "independent-beauty-frames"),
	});
	const engineSha256 = () => independentEngineSha256({ engineRoot });
	const independentFrames = createIndependentFrameRenderer({
		provider: independentProvider,
		cache,
		engineSha256,
	});
	const independentSequenceFrames = createIndependentSequenceFrameRenderer({
		provider: independentProvider,
		cache,
		engineSha256,
		sessionsDirectory,
		resolveCPU: createVideoSkeletonResolver({ environment }),
		resolveCoreML: async ({ signal }) => {
			const status = await provider.inspect({ signal, includeProfiles: false });
			signal.throwIfAborted();
			if (!status.available || !status.bodyVideo)
				throw new Error(status.message);
			const profile = await provider.inspectProfile({ signal });
			if (!profile.available) throw new Error(profile.message);
			return {
				identitySha256: profile.identitySha256,
				execution: profile.identity.execution,
				engineSha256: createHash("sha256")
					.update(await engineSha256())
					.update("\0")
					.update(profile.identitySha256)
					.digest("hex"),
			};
		},
	});
	return { independentProvider, independentFrames, independentSequenceFrames };
}
