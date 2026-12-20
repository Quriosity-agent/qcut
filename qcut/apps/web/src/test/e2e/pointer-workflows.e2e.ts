import { writeFile } from "node:fs/promises";
import { setTimeout as pause } from "node:timers/promises";
import { expect } from "@playwright/test";
import { isolatedElectronTest as test } from "./helpers/isolated-electron-fixture";
import { prepareAudio } from "./helpers/pointer-audio-case";
import { prepareCaption } from "./helpers/pointer-caption-case";
import { prepareColor } from "./helpers/pointer-color-case";
import {
	benchmarkRounds,
	createWorkflowInput,
	inOrder,
	inputModes,
	type PointerActions,
} from "./helpers/pointer-workflow";

function demonstration({
	actions,
}: {
	actions: PointerActions;
}): PointerActions {
	return {
		async click(target) {
			await actions.click(target);
			await pause(1050);
		},
		async fill(target) {
			await actions.fill(target);
			await pause(1200);
		},
	};
}

function trials({ count }: { count: number }) {
	// Rotate the first driver each round. Warm up all drivers before repeated measurements.
	const warmup = count > 1 ? 1 : 0;
	return Array.from(
		{ length: count + warmup },
		(_, i) => i + 1 - warmup
	).flatMap((round) => {
		const offset = Math.max(0, round - 1) % inputModes.length;
		return [...inputModes.slice(offset), ...inputModes.slice(0, offset)].map(
			(mode) => ({ round, mode })
		);
	});
}

const cases = {
	audio: prepareAudio,
	color: prepareColor,
	caption: prepareCaption,
};
for (const [name, prepare] of Object.entries(cases)) {
	test(`pointer workflow: ${name}`, async ({
		page,
		apiPort,
		apiToken,
		captureScreenshotVideo,
	}, testInfo) => {
		const count = benchmarkRounds();
		if (!apiToken) throw new Error("Expected isolated API token");
		test.setTimeout(120_000 + count * 45_000);
		const edit = await prepare({ page });
		if (process.env.QCUT_POINTER_DEMO === "1") {
			const input = createWorkflowInput({ apiPort, apiToken, mode: "named" });
			await edit(demonstration({ actions: input.actions }));
			await input.verify({ page });
			await input.clear({ page });
			return;
		}
		const results: Array<{ mode: string; ms: number; round: number }> = [];
		await inOrder({
			items: trials({ count }),
			run: async ({ mode, round }) => {
				const input = createWorkflowInput({ apiPort, apiToken, mode });
				const ms = await test.step(`${name} / ${mode} / ${round}`, async () => {
					const start = performance.now();
					await edit(input.actions);
					return performance.now() - start;
				});
				await input.verify({ page });
				if (round > 0) results.push({ mode, ms, round });
				console.log("pointer-round", name, mode, round, ms);
				await input.clear({ page });
			},
		});
		expect(results).toHaveLength(count * inputModes.length);
		const suffix = captureScreenshotVideo ? "-recorded" : "";
		await writeFile(
			testInfo.outputPath(name + suffix + ".json"),
			JSON.stringify(results, null, 2)
		);
	});
}
