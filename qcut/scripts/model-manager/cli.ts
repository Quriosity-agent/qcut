import path from "node:path";
import { ensureBeautyRuntime } from "../../electron/model-manager/beauty-runtime";
import { parseArgs } from "node:util";
import {
	ensureFeature,
	ensureModel,
	listModels,
} from "../../electron/model-manager/manager";
import {
	modelFeatures,
	includesModelPack,
	needsBeautyRuntime,
} from "../../electron/model-manager/paths";

const usage = [
	"bun scripts/model-manager/cli.ts list",
	"bun scripts/model-manager/cli.ts check|prepare <all|shot-split|body-photo|filter-v50|filter-v51|filter-scenes|effect-face|effect-body|effect-focus|effect-detail|effect-liquify|effect-mesh|effect-avatar|effect-matte|beauty-runtime> [--offline]",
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
	const features = [...modelFeatures, "beauty-runtime"] as const;
	const mac = process.platform === "darwin";
	const requiresBeauty = needsBeautyRuntime({ feature: key });
	if (!mac && requiresBeauty)
		throw new Error("Managed filter and effect runtimes require macOS.");
	const selected = features.filter(
		(feature) =>
			includesModelPack({ selected: key, feature }) ||
			(key === "all" &&
				(mac ||
					(feature !== "beauty-runtime" && !needsBeautyRuntime({ feature }))))
	);
	if (!selected.length || (command !== "check" && command !== "prepare"))
		throw new Error(usage);
	const checkOnly = command === "check";
	const results = await Promise.allSettled(
		selected.map(async (feature) => {
			const options = { checkOnly, offline: checkOnly || offline };
			if (feature === "beauty-runtime")
				return ensureBeautyRuntime({
					...options,
					engineRoot: path.resolve(
						import.meta.dir,
						"../../research/independent-beauty"
					),
					includeSkeleton: key === "beauty-runtime",
				});
			return ensureFeature({ feature, ...options });
		})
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
