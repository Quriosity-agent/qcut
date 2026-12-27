import type { CommandDef, FlagDef } from "./command-registry-types.js";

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
		examples: [
			`qcut studio ${action.replace("node-", "node ")}${example} --json`,
		],
	};
}

export const STUDIO_COMMANDS: Record<string, CommandDef> = Object.fromEntries(
	[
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
