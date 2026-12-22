import { parseArgs } from "node:util";
import {
	ensureFeature,
	ensureModel,
	listModels,
} from "../../electron/model-manager/manager";
import { modelFeatures } from "../../electron/model-manager/paths";

const usage = [
	"bun scripts/model-manager/cli.ts list",
	"bun scripts/model-manager/cli.ts check|prepare <all|shot-split|body-photo|filter-v50> [--offline]",
	"bun scripts/model-manager/cli.ts get <model-id> [--offline]",
].join("\n");

async function run({ args }: { args: string[] }) {
	const { values, positionals } = parseArgs({
		args,
		options: { offline: { type: "boolean" }, help: { type: "boolean" } },
		allowPositionals: true,
		strict: true,
	});
	if (values.help) return console.log(usage);
	const [command, key] = positionals;
	if (command === "list" && positionals.length === 1)
		return console.log(JSON.stringify(listModels()));
	if (positionals.length !== 2) throw new Error(usage);
	const offline = Boolean(values.offline);
	if (command === "get") {
		const result = await ensureModel({ id: key, offline });
		return console.log(JSON.stringify({ id: key, ...result }));
	}
	const selected = modelFeatures.filter(
		(feature) => key === "all" || key === feature
	);
	if (!selected.length || (command !== "check" && command !== "prepare"))
		throw new Error(usage);
	const checkOnly = command === "check";
	const results = await Promise.allSettled(
		selected.map((feature) =>
			ensureFeature({ feature, checkOnly, offline: checkOnly || offline })
		)
	);
	const status = results.map((result, index) => {
		const feature = selected[index];
		if (result.status === "fulfilled")
			return { feature, ok: true, ...result.value };
		process.exitCode = 1;
		return {
			feature,
			ok: false,
			error:
				result.reason instanceof Error
					? result.reason.message
					: "Model preparation failed",
		};
	});
	console.log(JSON.stringify(status));
}

run({ args: process.argv.slice(2) }).catch((error) => {
	console.error(
		error instanceof Error ? error.message : "Model command failed"
	);
	process.exitCode = 1;
});
