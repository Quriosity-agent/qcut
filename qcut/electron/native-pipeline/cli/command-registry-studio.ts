import type { CommandDef, FlagDef } from "./command-registry-types.js";
import {
	SYNC_ACTIONS,
	type StudioSyncRequest,
} from "../../ai-studio/contract.js";

const syncHelp: Record<StudioSyncRequest["action"], string> = {
	bind: "Bind a cloud canvas to the open local project and start automatic imports",
	status: "Read the binding, last sync, media and issue counts",
	now: "Start one incremental sync, even while auto-sync is paused",
	pause: "Stop automatic imports without removing files",
	resume: "Restart automatic imports while this project is open",
	unbind: "Forget the binding without removing media or the local mirror",
};

const waitForSync: FlagDef[] = [
	{
		name: "--wait-ready",
		type: "boolean",
		description: "Wait for media import; incomplete passes fail",
	},
	{
		name: "--timeout",
		type: "number",
		description: "Maximum wait in seconds (default 300, maximum 1800)",
	},
];

const cloud: FlagDef = {
	name: "--cloud-project-id",
	type: "string",
	description: "Require this UUID to match the visible cloud canvas",
};
const node: FlagDef = {
	name: "--node",
	type: "string",
	description: "Node ID, unique prefix or label",
	required: true,
};
const localProject: FlagDef = {
	name: "--project-id",
	type: "string",
	required: true,
	description: "Open local QCut project ID",
};
const exactNode: FlagDef = {
	...node,
	description: "Exact node ID, not a label or prefix",
};
const edits: FlagDef[] = [
	{ name: "--label", type: "string", description: "Node label" },
	{ name: "--prompt", type: "string", description: "Prompt text" },
	{ name: "--model", type: "string", description: "Studio model ID" },
	{
		name: "--params",
		type: "string",
		description: "Additional node parameters as a JSON object",
	},
];

function studio({
	action,
	description,
	flags = [],
	example = "",
}: {
	action: string;
	description: string;
	flags?: FlagDef[];
	example?: string;
}): CommandDef {
	return {
		name: `editor:studio:${action}`,
		category: "editor",
		description,
		flags,
		examples: [`qcut studio ${action.replace("-", " ")}${example} --json`],
	};
}

export const STUDIO_COMMANDS: Record<string, CommandDef> = Object.fromEntries(
	[
		...SYNC_ACTIONS.map((action) =>
			studio({
				action: `sync-${action}`,
				description: syncHelp[action],
				flags: [
					localProject,
					{
						...cloud,
						description: "Cloud canvas UUID to bind or require",
						required: action === "bind",
					},
					...(action === "pause" || action === "unbind" ? [] : waitForSync),
				],
				example:
					" --project-id <local-id>" +
					(action === "bind" ? " --cloud-project-id <uuid>" : ""),
			})
		),
		studio({
			action: "assets-list",
			description:
				"List synced canvas results with their library media and subtitles. Offline; never edits the timeline or cloud",
			flags: [
				localProject,
				{ ...cloud, description: "Require this UUID to match the binding" },
				{ ...exactNode, required: false },
			],
			example: " --project-id <local-id>",
		}),
		studio({
			action: "assets-select",
			description:
				"Save the preferred existing result of a node on this computer. Offline; never edits the timeline or cloud",
			flags: [
				localProject,
				{
					...cloud,
					description: "Bound cloud canvas UUID",
					required: true,
				},
				exactNode,
				{
					name: "--asset-id",
					type: "string",
					required: true,
					description: "Asset UUID of the result, from studio assets list",
				},
			],
			example:
				" --project-id <local-id> --cloud-project-id <uuid> --node <node-id> --asset-id <uuid>",
		}),
		studio({
			action: "open",
			description: "Show AI Studio or open a cloud canvas",
			flags: [{ ...cloud, description: "Cloud project UUID (omit to resume)" }],
		}),
		studio({
			action: "current",
			description: "Inspect the visible AI Studio page and cloud project ID",
		}),
		studio({
			action: "node-list",
			description: "List nodes and connections via wzrd",
			flags: [cloud],
		}),
		studio({
			action: "node-get",
			description: "Read one node and its connections",
			flags: [node, cloud],
			example: " --node <ref>",
		}),
		studio({
			action: "node-create",
			description: "Create a node without running it",
			flags: [
				{
					name: "--kind",
					type: "string",
					required: true,
					description: "Studio node type, e.g. Text or Image",
				},
				...edits,
				cloud,
			],
			example: " --kind Image --label Shot",
		}),
		studio({
			action: "node-update",
			description: "Edit a node without running it",
			flags: [node, ...edits, cloud],
			example: " --node <ref> --label Shot",
		}),
		studio({
			action: "node-connect",
			description: "Connect two nodes",
			flags: [
				{
					name: "--from",
					type: "string",
					required: true,
					description: "Source ref[:port]",
				},
				{
					name: "--to",
					type: "string",
					required: true,
					description: "Target ref[:port]",
				},
				cloud,
			],
			example: " --from <source> --to <target>",
		}),
		studio({
			action: "run",
			description:
				"Preview a node run. Charging requires --confirm, --cloud-project-id and --request-id",
			flags: [
				node,
				cloud,
				{
					name: "--dry-run",
					type: "boolean",
					description: "Only estimate the run (default)",
				},
				{
					name: "--confirm",
					type: "boolean",
					description: "Submit a potentially paid run",
				},
				{
					name: "--request-id",
					type: "string",
					description:
						"Unique run ID; reuse for retries of the same submission",
				},
			],
			example: " --node <ref> --dry-run",
		}),
		studio({
			action: "import",
			description:
				"Download one result and open the target local project to import it",
			flags: [
				node,
				cloud,
				{
					name: "--project-id",
					type: "string",
					required: true,
					description: "Local QCut project ID, not the cloud UUID",
				},
				{
					name: "--index",
					type: "number",
					description: "1-based output index (default 1)",
				},
			],
			example: " --node <ref> --project-id <local-id>",
		}),
	].map((command) => [command.name, command])
);
