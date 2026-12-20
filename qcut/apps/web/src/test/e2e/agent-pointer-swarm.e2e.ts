import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { expect } from "@playwright/test";
import {
	centerOf,
	clipBox,
	dropPointOnTrack,
	editorData,
	readTimeline,
	runPointer,
} from "./helpers/agent-pointer";
import { importTestVideo } from "./helpers/e2e-panel-helpers";
import { createTestProject } from "./helpers/electron-helpers";
import { isolatedElectronTest as test } from "./helpers/isolated-electron-fixture";

test("named pointers move together and independently edit the timeline", async ({
	page,
	apiPort,
}) => {
	test.setTimeout(150_000);
	const directory = resolve(
		process.env.QCUT_SWARM_EVIDENCE ?? "output/playwright/agent-pointer-swarm"
	);
	await mkdir(directory, { recursive: true });
	const capture = (name: string) =>
		page.screenshot({ scale: "css", path: resolve(directory, name + ".png") });
	const cli = (...args: string[]) => runPointer({ apiPort, args });
	const cursors = page.getByTestId("agent-pointer-cursor");
	const positions = () =>
		cursors.evaluateAll((nodes) =>
			Object.fromEntries(
				nodes.map((node) => {
					const { x, y } = node.getBoundingClientRect();
					return [
						node.getAttribute("data-pointer-id"),
						{ x: Math.round(x + 2), y: Math.round(y + 2) },
					];
				})
			)
		);
	await createTestProject(page, "Swarm Studio");
	await importTestVideo(page);
	const from = await centerOf({ page, testId: "media-item" });
	const to = await dropPointOnTrack({ page });
	const { width, height } = await page.evaluate(() => ({
		width: innerWidth,
		height: innerHeight,
	}));
	const destinations = {
		"素材": from,
		"剪辑": { x: Math.round(width * 0.48), y: to.y },
		"预览": { x: Math.round(width * 0.53), y: Math.round(height * 0.3) },
		"属性": { x: Math.round(width * 0.83), y: Math.round(height * 0.38) },
	};
	const pointers = Object.entries(destinations).map(([pointerId, point]) => ({
		pointerId,
		...point,
	}));
	await capture("01-before");
	const origin = { x: Math.round(width / 2), y: Math.round(height / 2) };
	const start = pointers.map(({ pointerId }) => ({ pointerId, ...origin }));
	await cli(
		"editor:pointer:swarm",
		"--data",
		JSON.stringify(start),
		"--duration-ms",
		"0"
	);
	await expect(cursors).toHaveCount(4);
	await expect
		.poll(positions)
		.toEqual(
			Object.fromEntries(start.map(({ pointerId }) => [pointerId, origin]))
		);
	const initial = await positions();
	const [swarm, motion] = await Promise.all([
		cli(
			"editor:pointer:swarm",
			"--data",
			JSON.stringify(pointers),
			"--duration-ms",
			"1900"
		),
		(async () => {
			await expect
				.poll(async () => {
					const current = await positions();
					return Object.keys(destinations).every(
						(id) =>
							Math.hypot(
								current[id].x - initial[id].x,
								current[id].y - initial[id].y
							) > 10
					);
				})
				.toBe(true);
			const moving = await positions();
			await capture("02-moving");
			return { initial, moving };
		})(),
	]);
	await expect.poll(positions).toEqual(destinations);
	await capture("03-formation");
	expect((await readTimeline(page)).elements).toBe(0);
	const drag = await cli(
		"editor:pointer:drag",
		"--pointer-id",
		"素材",
		"--from-x",
		String(from.x),
		"--from-y",
		String(from.y),
		"--to-x",
		String(to.x),
		"--to-y",
		String(to.y),
		"--duration-ms",
		"850",
		"--dnd",
		"html5",
		"--force"
	);
	const { center, box } = await clipBox({ page, index: 0 });
	const afterDrop = await readTimeline(page);
	expect(afterDrop.mediaElements).toBe(1);
	expect(editorData(drag)).toMatchObject({
		pointerId: "素材",
		dnd: { intercepted: true, backend: "cdp-dispatch-drag-event" },
	});
	await expect.poll(positions).toEqual({ ...destinations, "素材": to });
	await capture("04-drop");
	// A successful drop already selects the clip. Clear it before testing the next cursor.
	const blank = {
		x: Math.round(
			box.x + box.width + 48 < width ? box.x + box.width + 48 : box.x - 48
		),
		y: to.y,
	};
	const deselect = await cli(
		"editor:pointer:click",
		"--pointer-id",
		"属性",
		"--x",
		String(blank.x),
		"--y",
		String(blank.y),
		"--force"
	);
	await expect
		.poll(async () => (await readTimeline(page)).selectedElements)
		.toBe(0);
	const clearedSelection = await readTimeline(page);
	await capture("04b-deselected");
	const click = await cli(
		"editor:pointer:click",
		"--pointer-id",
		"剪辑",
		"--x",
		String(center.x),
		"--y",
		String(center.y),
		"--force"
	);
	await expect
		.poll(async () => (await readTimeline(page)).selectedElements)
		.toBe(1);
	expect(editorData(click)).toMatchObject({
		pointerId: "剪辑",
		action: "click",
		...center,
	});
	const edited = { ...destinations, "素材": to, "剪辑": center, "属性": blank };
	await expect.poll(positions).toEqual(edited);
	const state = await cli("editor:pointer:state", "--pointer-id", "剪辑");
	expect(editorData(state)).toMatchObject({ pointerId: "剪辑", ...center });
	await capture("05-selected");
	const seek = await cli(
		"editor:pointer:drag",
		"--pointer-id",
		"预览",
		"--from",
		"timeline.playhead",
		"--to-time",
		"5",
		"--duration-ms",
		"950",
		"--force"
	);
	const scrub = editorData<{ method: string; achievedTime: number }>(seek);
	expect(scrub?.method).toBe("drag");
	expect(Math.abs((scrub?.achievedTime ?? 0) - 5)).toBeLessThan(0.25);
	await expect(cursors).toHaveCount(4);
	const preview = await cli(
		"editor:pointer:wait-for",
		"--target",
		"preview.frame-ready",
		"--timeout-ms",
		"15000"
	);
	await capture("06-scrub");
	const sequence = await cli(
		"editor:pointer:sequence",
		"--actions",
		JSON.stringify([
			{
				action: "swarm",
				durationMs: 1050,
				pointers: pointers.filter(({ pointerId }) => pointerId !== "剪辑"),
			},
		]),
		"--force"
	);
	await expect.poll(positions).toEqual({ ...destinations, 剪辑: center });
	await capture("07-preview");
	await cli("editor:pointer:hide", "--pointer-id", "预览");
	await expect(cursors).toHaveCount(3);
	await expect
		.poll(positions)
		.toEqual({ "素材": from, "剪辑": center, "属性": destinations.属性 });
	await capture("08-hide-one");
	await cli("editor:pointer:hide");
	await expect(cursors).toHaveCount(0);
	await capture("09-clear");
	await writeFile(
		resolve(directory, "evidence.json"),
		JSON.stringify(
			{
				width,
				height,
				pointers,
				motion,
				swarm,
				drag,
				afterDrop,
				deselect,
				clearedSelection,
				preview,
				click,
				seek,
				sequence,
				state,
				timeline: await readTimeline(page),
			},
			null,
			2
		)
	);
});
