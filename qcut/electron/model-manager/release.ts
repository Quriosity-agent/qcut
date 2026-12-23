import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { Readable } from "node:stream";
import { promisify } from "node:util";

const repository = "Quriosity-agent/qcut-models";
const repoId = 1506587152;
const apiRoot = "repos/" + repository;
const accessMessage =
	"Private model access unavailable. Check your connection and run gh auth login with an account that can read qcut-models.";
const runFile = promisify(execFile);

export class ModelAccessError extends Error {}

export interface ReleaseAsset {
	name: string;
	tag: string;
	bytes: number;
	sha256: string;
}

function githubCLI() {
	if (process.platform === "darwin") {
		for (const file of ["/opt/homebrew/bin/gh", "/usr/local/bin/gh"]) {
			if (existsSync(file)) return file;
		}
	}
	return "gh";
}

const options = () => ({
	windowsHide: true,
	env: {
		...process.env,
		GH_PROMPT_DISABLED: "1",
		GH_FORCE_TTY: "",
		GH_DEBUG: "",
	},
});

async function metadata({
	endpoint,
	signal,
}: {
	endpoint: string;
	signal?: AbortSignal;
}): Promise<unknown> {
	try {
		const { stdout } = await runFile(
			githubCLI(),
			["api", "--hostname", "github.com", endpoint],
			{ ...options(), signal, maxBuffer: 2 * 1024 * 1024, timeout: 30_000 }
		);
		return JSON.parse(stdout);
	} catch {
		signal?.throwIfAborted();
		// gh error output can contain temporary asset URLs and authentication details.
		throw new ModelAccessError(accessMessage);
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object";
}

export async function authorizedAssetId({
	asset,
	query = metadata,
	signal,
}: {
	asset: ReleaseAsset;
	query?: typeof metadata;
	signal?: AbortSignal;
}) {
	signal?.throwIfAborted();
	const repo = await query({ endpoint: apiRoot, signal });
	signal?.throwIfAborted();
	if (
		!isRecord(repo) ||
		repo.id !== repoId ||
		repo.full_name !== repository ||
		repo.visibility !== "private" ||
		repo.private !== true ||
		repo.fork !== false ||
		!isRecord(repo.permissions) ||
		repo.permissions.pull !== true
	) {
		throw new ModelAccessError(
			"Model repository identity, private visibility or read permission check failed."
		);
	}
	const release = await query({
		signal,
		endpoint: apiRoot + "/releases/tags/" + encodeURIComponent(asset.tag),
	});
	signal?.throwIfAborted();
	if (
		!isRecord(release) ||
		release.draft !== false ||
		release.tag_name !== asset.tag ||
		!Array.isArray(release.assets)
	)
		throw new Error("Model release is unavailable.");
	const matches: unknown[] = release.assets.filter(
		(row: unknown) => isRecord(row) && row.name === asset.name
	);
	const row = matches[0];
	if (
		matches.length !== 1 ||
		!isRecord(row) ||
		row.state !== "uploaded" ||
		typeof row.id !== "number" ||
		!Number.isSafeInteger(row.id) ||
		row.id < 1 ||
		row.size !== asset.bytes ||
		row.digest !== "sha256:" + asset.sha256
	) {
		throw new Error("Model release asset does not match the registry.");
	}
	return row.id;
}

export async function downloadAsset({
	asset,
	signal,
}: {
	asset: ReleaseAsset;
	signal?: AbortSignal;
}) {
	const id = await authorizedAssetId({ asset, signal });
	signal?.throwIfAborted();
	const child = spawn(
		githubCLI(),
		[
			"api",
			"--hostname",
			"github.com",
			"-H",
			"Accept: application/octet-stream",
			apiRoot + "/releases/assets/" + id,
		],
		{
			...options(),
			signal,
			stdio: ["ignore", "pipe", "ignore"],
			timeout: 600_000,
		}
	);
	const completed = new Promise<boolean>((resolve) => {
		child.once("error", () => resolve(false));
		child.once("close", (code) => resolve(code === 0));
	});
	async function* bytes() {
		try {
			for await (const chunk of child.stdout) yield chunk;
			if (!(await completed)) throw new ModelAccessError(accessMessage);
		} finally {
			if (child.exitCode === null && !child.killed) child.kill();
		}
	}
	return Readable.from(bytes(), { objectMode: false });
}
