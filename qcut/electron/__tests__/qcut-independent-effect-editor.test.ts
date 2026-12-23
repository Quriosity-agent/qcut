// @vitest-environment node
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { IndependentEffectFrameRequest } from "../jianying-effect/jianying-effect-contract.js";
import {
	createEditorEffectRenderer,
	independentDefinition,
	independentEditorStatus,
} from "../qcut-independent-effect/editor.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";

vi.mock("../jianying-effect/catalog.js", () => ({
	qcutManagedEffectPackageRoot: () => undefined,
}));

const catalog = independentEffectLibrary();
const historyNames = ["幻影", "幻影 II", "迷离", "卡机"];
function preset({ name }: { name: string }) {
	const item = catalog.effects.find((entry) => entry.name === name);
	if (!item) throw new Error(`Missing preset: ${name}`);
	return {
		effectId: item.id,
		packageHash: item.packageHash,
		frame: 0,
		durationSeconds: 3,
	};
}

const mirror = preset({ name: "镜像" });
const fade = { ...preset({ name: "白色渐显" }), frame: 45 };
const bars = preset({ name: "电影感画幅" });

function fixture() {
	const renderer = createEditorEffectRenderer();
	onTestFinished(() => renderer.dispose());
	const rgba = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
	const draw = (options: Partial<IndependentEffectFrameRequest> = {}) =>
		renderer.frame({
			request: {
				width: 2,
				height: 4,
				frameRate: 25,
				rgba,
				effects: [mirror],
				...options,
			},
		});
	return { renderer, rgba, draw };
}

describe("independent editor effects", () => {
	it("lists only seekable presets and counts installed effects without a cache", async () => {
		const status = await independentEditorStatus();
		const seekable = catalog.effects.filter(
			(item) => !historyNames.includes(item.name)
		);
		expect(seekable.length).toBe(catalog.effects.length - historyNames.length);
		expect(status.state).toBe("ready");
		expect(status.bridgeReady).toBe(false);
		expect(status.effects).toEqual(seekable);
		expect(status.categories).toEqual(catalog.categories);
		expect(status.availableCount).toBe(
			seekable.filter((item) => item.supported).length
		);
		expect(status.availableCount).toBeLessThan(seekable.length);
	});

	it("uses the layer order, local frame and alpha without mutating the input", async () => {
		const { draw, rgba } = fixture();
		const original = rgba.slice();
		const [first, second, third] = await Promise.all([
			draw({ effects: [fade, bars] }),
			draw({ effects: [bars, fade] }),
			draw({ effects: [{ ...fade, frame: 0 }] }),
		]);
		for (let i = 0; i < rgba.length; i++) {
			const alpha = i % 4 === 3;
			const inBar = i < 8 || i >= 24;
			expect(first[i]).toBe(alpha ? rgba[i] : inBar ? 0 : 255);
			expect(second[i]).toBe(alpha ? rgba[i] : 255);
			expect(third[i]).toBe(alpha ? rgba[i] : 0);
		}
		expect(rgba).toEqual(original);
	});

	it("recomputes changed settings and restores the unadjusted clock on seek", async () => {
		const { draw } = fixture();
		const adjusted = {
			...fade,
			adjustValues: [{ key: "effects_adjust_speed", value: 0.33 }],
		};
		const [start, edit, retimed, restored] = await Promise.all([
			draw({ effects: [fade] }),
			draw({ effects: [adjusted] }),
			draw({ effects: [fade], frameRate: 50 }),
			draw({ effects: [fade] }),
		]);
		expect(start[0]).toBe(255);
		expect(edit[0]).toBe(254);
		expect(retimed[0]).toBeLessThan(129);
		expect(retimed[0]).toBeGreaterThan(126);
		expect(restored).toEqual(start);
	});

	it.each(
		historyNames
	)("rejects %s even when an imported project requests it", async (name) => {
		const { draw } = fixture();
		await expect(draw({ effects: [mirror, preset({ name })] })).rejects.toThrow(
			/sequential CLI/
		);
	});

	it("binds a namespaced effect ID to its exact package revision", async () => {
		expect(independentDefinition(mirror)).toEqual({
			effectId: "7399493298437492002",
			packageHash: "38820e94f0348e59f96c4487370d12bb",
		});
		expect(() => independentDefinition({ effectId: mirror.effectId })).toThrow(
			/revision/
		);
		expect(() =>
			independentDefinition({ ...mirror, effectId: "7399493298437492002" })
		).toThrow(/revision/);
		expect(() =>
			independentDefinition({ ...mirror, packageHash: "../package" })
		).toThrow(/revision/);
		const { draw } = fixture();
		await expect(
			draw({ effects: [{ ...mirror, packageHash: fade.packageHash }] })
		).rejects.toThrow(/version/);
	});

	it("rejects invalid frame buffers, timing and layer counts before queueing", () => {
		const { draw } = fixture();
		expect(() => draw({ rgba: new Uint8Array(31) })).toThrow(/editor frame/);
		expect(() => draw({ frameRate: 0 })).toThrow(/editor frame/);
		expect(() => draw({ effects: [] })).toThrow(/editor frame/);
		expect(() =>
			draw({ effects: Array.from({ length: 33 }, () => mirror) })
		).toThrow(/editor frame/);
		for (const frame of [-1, 0.5, 75]) {
			expect(() => draw({ effects: [{ ...mirror, frame }] })).toThrow(/window/);
		}
		expect(() =>
			draw({ effects: [{ ...mirror, durationSeconds: NaN }] })
		).toThrow(/window/);
	});

	it("recovers from a failed layer and runs the next queued request on the original pixels", async () => {
		const { draw, rgba } = fixture();
		const invalid = {
			...bars,
			adjustValues: [{ key: "effects_adjust_range", value: 2 }],
		};
		const failure = draw({ effects: [mirror, invalid] });
		const next = draw();
		await expect(failure).rejects.toThrow(/adjustment/);
		expect((await next).slice(0, 4)).toEqual(rgba.slice(4, 8));
	});

	it("bounds the queue, cancels pending frames and rejects all work after disposal", async () => {
		const { draw, renderer } = fixture();
		const pending = Array.from({ length: 4 }, () => draw());
		expect(() => draw()).toThrow(/queue is full/);
		const results = Promise.allSettled(pending);
		await renderer.dispose();
		for (const result of await results) {
			expect(result).toMatchObject({
				status: "rejected",
				reason: { name: "AbortError" },
			});
		}
		expect(() => draw()).toThrow(/abort/i);
	});
});
