import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { CLIRunOptions } from "../cli/cli-runner/types.js";

export function nodeRef({
	value,
	flag = "node",
}: {
	value?: string;
	flag?: string;
}) {
	if (!value?.trim() || value.trimStart().startsWith("-")) {
		throw new Error(`Expected a non-option value for --${flag}`);
	}
	return value.trim();
}

export function studioArgs({ options }: { options: CLIRunOptions }): string[] {
	const { node, kind, label, params, prompt, model } = options;
	switch (options.command) {
		case "editor:studio:node-list":
			return ["node", "list"];
		case "editor:studio:node-get":
			return ["node", "get", nodeRef({ value: node })];
		case "editor:studio:node-connect":
			return [
				"node",
				"connect",
				nodeRef({ value: options.from, flag: "from" }),
				nodeRef({ value: options.to, flag: "to" }),
			];
		case "editor:studio:node-create":
		case "editor:studio:node-update": {
			const create = options.command === "editor:studio:node-create";
			const args = create
				? ["node", "create", `--type=${nodeRef({ value: kind, flag: "kind" })}`]
				: ["node", "update", nodeRef({ value: node })];
			const patch = params === undefined ? {} : JSON.parse(params);
			if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
				throw new Error("--params must be a JSON object");
			}
			if (prompt !== undefined) patch.prompt = prompt;
			if (model !== undefined) patch.model = model;
			if (Object.keys(patch).length)
				args.push(`--params=${JSON.stringify(patch)}`);
			if (label !== undefined) args.push(`--label=${label}`);
			if (!create && args.length === 3)
				throw new Error("Specify --prompt, --model, --params or --label");
			return args;
		}
		case "editor:studio:run": {
			const ref = nodeRef({ value: node });
			if (ref.includes(",")) throw new Error("Run one Studio node at a time");
			const args = ["run", `--nodes=${ref}`];
			if (options.confirm !== true) return [...args, "--dry-run"];
			if (
				options.dryRun ||
				!options.cloudProjectId ||
				!options.requestId?.trim()
			) {
				throw new Error(
					"Use --confirm with --cloud-project-id and --request-id, without --dry-run"
				);
			}
			return [...args, `--request-id=${options.requestId}`];
		}
		default:
			throw new Error("Unknown Studio operation");
	}
}

export type StudioRunner = (request: {
	cloudProjectId: string;
	args: string[];
	signal?: AbortSignal;
}) => Promise<Record<string, unknown>[]>;

export const runWzrd: StudioRunner = ({ cloudProjectId, args, signal }) => {
	const installed = join(
		homedir(),
		".wzrd",
		"bin",
		process.platform === "win32" ? "wzrd.exe" : "wzrd"
	);
	const command = existsSync(installed) ? installed : "wzrd";
	const env = { ...process.env };
	delete env.QCUT_API_TOKEN;
	return new Promise((resolve, reject) => {
		// No shell, arbitrary flags or .wzrd/project.json fallback. Authentication
		// belongs to the signed-in CLI, not the Electron browser session.
		const child = execFile(
			command,
			[...args, "--project", cloudProjectId, "--json"],
			{
				env,
				signal,
				maxBuffer: 32 * 1024 * 1024,
				timeout: 30 * 60_000,
				windowsHide: true,
			},
			(error, stdout, stderr) => {
				if (error) {
					const message =
						error.code === "ENOENT"
							? "Install wzrd and sign in with wzrd login before using Studio nodes"
							: stderr.trim().slice(-1000) ||
								`wzrd failed (${error.code ?? error.signal})`;
					reject(new Error(message));
					return;
				}
				try {
					const records = stdout
						.split(/\r?\n/)
						.filter((line) => line.trim())
						.map((line) => JSON.parse(line));
					resolve(records);
				} catch {
					reject(
						new Error(
							"Invalid NDJSON returned by wzrd; check your installed version"
						)
					);
				}
			}
		);
		// wzrd node create also accepts piped node references.
		child.stdin?.end();
	});
};
