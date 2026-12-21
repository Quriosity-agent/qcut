import { readFile, writeFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import { probeVideoFrames } from "./helpers/desktop-export-evidence";
import { runPointer, editorData } from "./helpers/agent-pointer";
import { isolatedElectronTest as test } from "./helpers/isolated-electron-fixture";
import { benchmarkRounds, inOrder } from "./helpers/pointer-workflow";
import { prepareAudioClicks } from "./helpers/pointer-audio-case";

type AudioPlan = Awaited<ReturnType<typeof prepareAudioClicks>>;

async function captureMix({
	mix,
	expected,
	run,
}: Pick<AudioPlan, "mix" | "expected"> & {
	run: () => Promise<unknown>;
}) {
	const probe = await mix.evaluateHandle(({ read, store }) => {
		const states = [read()];
		const unsubscribe = store.subscribe(() => {
			const next = read();
			if (JSON.stringify(next) !== JSON.stringify(states.at(-1)))
				states.push(next);
		});
		return { states, unsubscribe };
	});
	try {
		const start = performance.now();
		await run();
		const ms = performance.now() - start;
		// The final mix equals the initial one, so wait for the entire click history.
		let states: typeof expected = [];
		await expect
			.poll(async () => {
				states = await probe.evaluate(({ states }) => states);
				return states;
			})
			.toEqual(expected);
		return { ms, states };
	} finally {
		await probe.evaluate(({ unsubscribe }) => unsubscribe());
		await probe.dispose();
	}
}
test.describe("CLI cost", () => {
	test.skip(
		process.env.QCUT_POINTER_BATCH !== "1",
		"Set QCUT_POINTER_BATCH=1 to benchmark CLI launches"
	);
	test("six named audio clicks in separate CLI processes, a sequence and one batch", async ({
		page,
		apiPort,
	}, testInfo) => {
		const count = benchmarkRounds();
		test.setTimeout(120_000 + count * 60_000);
		const { actions, mix, expected } = await prepareAudioClicks({ page });
		const cursors = page.getByTestId("agent-pointer-cursor");
		const names = [
			...new Set(actions.map(({ pointerId }) => pointerId)),
		].sort();
		const individual = () =>
			inOrder({
				items: actions,
				run: ({ pointerId, x, y, holdMs, durationMs }) =>
					runPointer({
						apiPort,
						args: [
							"editor:pointer:click",
							"--pointer-id",
							pointerId,
							"--x",
							String(x),
							"--y",
							String(y),
							"--duration-ms",
							String(durationMs),
							"--hold-ms",
							String(holdMs),
							"--force",
						],
					}),
			});
		const sequence = () =>
			runPointer({
				apiPort,
				args: [
					"editor:pointer:sequence",
					"--actions",
					JSON.stringify(actions),
					"--force",
				],
			});
		const batch = () =>
			runPointer({
				apiPort,
				args: [
					"editor:pointer:sequence",
					"--actions",
					JSON.stringify([
						{
							action: "batch",
							steps: actions.map(({ action, x, y, pointerId }) => ({
								action,
								x,
								y,
								pointerId,
							})),
						},
					]),
					"--force",
				],
			});
		const modes = [
			{ mode: "individual", run: individual },
			{ mode: "sequence", run: sequence },
			{ mode: "batch", run: batch },
		];
		const warmups = count > 1 ? 1 : 0;
		const plan = Array.from(
			{ length: count + warmups },
			(_, i) => i + 1 - warmups
		).flatMap((round) => {
			const offset = round % modes.length;
			const order = [...modes.slice(offset), ...modes.slice(0, offset)];
			return order.map(({ mode, run }) => ({ round, mode, run }));
		});
		const results: Array<{ round: number; mode: string; ms: number }> = [];
		const traces: Array<{
			round: number;
			mode: string;
			states: typeof expected;
		}> = [];
		await inOrder({
			items: plan,
			run: async ({ round, run, mode }) => {
				await test.step(`audio CLI / ${mode} / ${round}`, async () => {
					const { ms, states } = await captureMix({ mix, expected, run });
					if (round > 0) {
						results.push({ round, mode, ms });
						traces.push({ round, mode, states });
					}
					console.log("pointer-batch", mode, round, ms);
					await expect(cursors).toHaveCount(names.length);
					expect(
						await cursors.evaluateAll((nodes) =>
							nodes.map((node) => node.getAttribute("data-pointer-id")).sort()
						)
					).toEqual(names);
					await runPointer({ apiPort, args: ["editor:pointer:hide"] });
					await expect(cursors).toHaveCount(0);
				});
			},
		});
		await mix.dispose();
		expect(results).toHaveLength(count * modes.length);
		await Promise.all([
			writeFile(
				testInfo.outputPath("batch.json"),
				JSON.stringify(results, null, 2)
			),
			writeFile(
				testInfo.outputPath("batch-states.json"),
				JSON.stringify(traces, null, 2)
			),
		]);
	});
});
test.describe("Editor recording", () => {
	test.skip(
		process.env.QCUT_POINTER_RECORD !== "1",
		"Set QCUT_POINTER_RECORD=1 to exercise the editor recorder"
	);
	test("record a named audio sequence and its event track", async ({
		page,
		apiPort,
	}, testInfo) => {
		test.setTimeout(150000);
		const { actions, mix, expected } = await prepareAudioClicks({ page });
		const windows = editorData<{
			windows: Array<{ id: number; main: boolean }>;
		}>(await runPointer({ apiPort, args: ["editor:windows"] }));
		const main = windows?.windows.find((w) => w.main);
		if (!main) throw new Error("Expected a main editor window");
		const recording = testInfo.outputPath("three-track.mp4");
		const track = testInfo.outputPath("three-track.json");
		const steps = [
			{
				action: "swarm",
				durationMs: 1000,
				pointers: actions
					.slice(0, 3)
					.map(({ pointerId, x, y }) => ({ pointerId, x, y })),
			},
			...actions.flatMap((click, index) => [
				{ ...click, holdMs: 100 },
				{ action: "sleep", durationMs: index === 2 ? 1400 : 750 },
			]),
		];
		await captureMix({
			mix,
			expected,
			run: () =>
				runPointer({
					apiPort,
					args: [
						"editor:pointer:sequence",
						"--actions",
						JSON.stringify(steps),
						"--window-id",
						String(main.id),
						"--record",
						recording,
						"--event-track",
						track,
						"--preroll-ms",
						"350",
						"--postroll-ms",
						"500",
						"--force",
					],
				}),
		});
		const stream = probeVideoFrames({ file: recording });
		expect(Number(stream.nb_read_frames)).toBeGreaterThan(1);
		const events: {
			durationMs: number;
			events: Array<{
				action: string;
				success: boolean;
				startMs: number;
				endMs: number;
				result?: { pointerId?: string };
			}>;
		} = JSON.parse(await readFile(track, "utf8"));
		expect(
			Math.abs(Number(stream.duration) * 1000 - events.durationMs),
			"Recording and event track duration drift in ms"
		).toBeLessThan(500);
		expect(events.events.map((event) => event.action)).toEqual(
			steps.map((step) => step.action)
		);
		let previousEndMs = 0;
		for (const [index, event] of events.events.entries()) {
			const step = steps[index];
			const label = `Event ${index} (${event.action})`;
			expect(event.success, label).toBe(true);
			expect(event.startMs, label).toBeGreaterThanOrEqual(previousEndMs);
			expect(event.endMs, label).toBeGreaterThanOrEqual(event.startMs);
			expect(event.endMs, label).toBeLessThanOrEqual(events.durationMs);
			if (step.action === "sleep") {
				// Allow millisecond clock rounding and a late timer under recording load.
				const elapsed = event.endMs - event.startMs;
				expect(elapsed, label).toBeGreaterThanOrEqual(step.durationMs - 2);
				expect(elapsed, label).toBeLessThanOrEqual(step.durationMs + 250);
			}
			previousEndMs = event.endMs;
		}
		expect(
			events.events
				.filter((event) => event.action === "click")
				.map((event) => event.result?.pointerId)
		).toEqual(actions.map((click) => click.pointerId));
		expect(await mix.evaluate(({ read }) => read())).toEqual(expected.at(-1));
		await mix.dispose();
	});
});
