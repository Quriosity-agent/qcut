import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { Readable } from "node:stream";
import { promisify } from "node:util";

const repositories = {
	models: {
		name: "Quriosity-agent/qcut-models",
		id: 1506587152,
		label: "Model",
	},
	fonts: { name: "Quriosity-agent/qcut-fonts", id: 1515978208, label: "Font" },
} as const;

type ReleaseSource = keyof typeof repositories;

function accessMessage({ source }: { source: ReleaseSource }) {
	return `Private asset access unavailable. Check your connection and run gh auth login with an account that can read ${repositories[source].name}.`;
}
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
	source,
}: {
	endpoint: string;
	source: ReleaseSource;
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
		throw new ModelAccessError(accessMessage({ source }));
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object";
}

export async function authorizedAssetId({
	asset,
	source = "models",
	query,
	signal,
}: {
	asset: ReleaseAsset;
	source?: ReleaseSource;
	query?: (request: {
		endpoint: string;
		signal?: AbortSignal;
	}) => Promise<unknown>;
	signal?: AbortSignal;
}) {
	signal?.throwIfAborted();
	const { name, id, label } = repositories[source];
	const apiRoot = "repos/" + name;
	const lookup = query ?? ((request) => metadata({ ...request, source }));
	const repo = await lookup({ endpoint: apiRoot, signal });
	signal?.throwIfAborted();
	if (
		!isRecord(repo) ||
		repo.id !== id ||
		repo.full_name !== name ||
		repo.visibility !== "private" ||
		repo.private !== true ||
		repo.fork !== false ||
		!isRecord(repo.permissions) ||
		repo.permissions.pull !== true
	) {
		throw new ModelAccessError(
			`${label} repository identity, private visibility or read permission check failed.`
		);
	}
	const release = await lookup({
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
		throw new Error(`${label} release is unavailable.`);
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
		throw new Error(`${label} release asset does not match the registry.`);
	}
	return row.id;
}

export async function downloadAsset({
	asset,
	signal,
	source = "models",
}: {
	asset: ReleaseAsset;
	source?: ReleaseSource;
	signal?: AbortSignal;
}) {
	const id = await authorizedAssetId({ asset, signal, source });
	signal?.throwIfAborted();
	const child = spawn(
		githubCLI(),
		[
			"api",
			"--hostname",
			"github.com",
			"-H",
			"Accept: application/octet-stream",
			`repos/${repositories[source].name}/releases/assets/${id}`,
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
			if (!(await completed))
				throw new ModelAccessError(accessMessage({ source }));
		} finally {
			if (child.exitCode === null && !child.killed) child.kill();
		}
	}
	return Readable.from(bytes(), { objectMode: false });
}
