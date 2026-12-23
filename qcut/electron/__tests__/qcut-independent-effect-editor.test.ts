// @vitest-environment node
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { IndependentEffectFrameRequest } from "../jianying-effect/jianying-effect-contract.js";
import {
	createEditorEffectRenderer,
	independentDefinition,
	independentEditorStatus,
} from "../qcut-independent-effect/editor.js";
import { createIndependentEffectFrame } from "../qcut-independent-effect/frame.js";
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
	it("offers the complete catalog with replay support and counts installed effects", async () => {
		const status = await independentEditorStatus();
		const seekable = catalog.effects;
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
	)("rejects %s without a timeline or cover identity", async (name) => {
		const { draw } = fixture();
		await expect(draw({ effects: [mirror, preset({ name })] })).rejects.toThrow(
			/sequential CLI/
		);
	});

	it.each(
		historyNames
	)("replays independent %s layers exactly like two sequential CLI passes", async (name) => {
		const { draw } = fixture();
		const fx = preset({ name });
		const definition = independentDefinition(fx);
		const make = () =>
			createIndependentEffectFrame({
				definition,
				width: 2,
				height: 4,
				frameRate: 25,
			});
		const first = make(),
			second = make();
		const input = ({ frame }: { frame: number }) =>
			Uint8Array.from({ length: 32 }, (_, i) => (frame * 81 + i * 7) % 256);
		const run = ({
			frame,
			sequenceId = "main",
		}: {
			frame: number;
			sequenceId?: string;
		}) =>
			draw({
				sequenceId,
				rgba: input({ frame }),
				effects: [0, 2].map((layerIndex) => ({ ...fx, frame, layerIndex })),
			});
		const expected = Array.from({ length: 14 }, (_, frame) => {
			const seconds = frame / 25;
			const layer = first({ input: input({ frame }), seconds });
			return second({ input: layer, seconds });
		});
		const compare = ({ count }: { count: number }) =>
			expected.slice(0, count).reduce(async (previous, pixels, frame) => {
				await previous;
				expect(await run({ frame })).toEqual(pixels);
			}, Promise.resolve());
		await compare({ count: 10 });
		await draw({ still: true, effects: [{ ...fx, frame: 2 }] });
		expect(await run({ frame: 10 })).toEqual(expected[10]);
		await expect(run({ frame: 12 })).rejects.toThrow(
			"QCUT_EFFECT_REPLAY_REQUIRED_12"
		);
		await compare({ count: 14 });
		await expect(run({ frame: 5 })).rejects.toThrow(
			"QCUT_EFFECT_REPLAY_REQUIRED_5"
		);
		await compare({ count: 6 });
		await expect(run({ frame: 6, sequenceId: "export" })).rejects.toThrow(
			"QCUT_EFFECT_REPLAY_REQUIRED_6"
		);
	});
	it("checks that a history request cannot alias another layer, cover or sequence", async () => {
		const { draw } = fixture();
		const fx = { ...preset({ name: "幻影" }), layerIndex: 0 };
		expect(() => draw({ sequenceId: "", effects: [fx] })).toThrow(/sequence/);
		expect(() => draw({ sequenceId: "timeline", effects: [fx, fx] })).toThrow(
			/order/
		);
		expect(() =>
			draw({ sequenceId: "timeline", effects: [{ ...fx, layerIndex: -1 }] })
		).toThrow(/order/);
		expect(() =>
			draw({ sequenceId: "timeline", still: true, effects: [fx] })
		).toThrow(/cover/);
		expect(() =>
			draw({
				still: true,
				effects: [{ ...fx, durationSeconds: 6, frame: 121 }],
			})
		).toThrow(/cover/);
		await expect(
			draw({
				sequenceId: "a",
				effects: Array.from({ length: 5 }, (_, layerIndex) => ({
					...fx,
					layerIndex,
				})),
			})
		).rejects.toThrow(/Too many/);
		await draw({ sequenceId: "main", effects: [fx] });
		await expect(
			draw({
				sequenceId: "main",
				effects: [
					{
						...fx,
						frame: 1,
						adjustValues: [{ key: "effects_adjust_speed", value: 0.23 }],
					},
				],
			})
		).rejects.toThrow("QCUT_EFFECT_REPLAY_REQUIRED_1");
	});
	it("reuses only identical paused frames without advancing or leaking cached pixels", async () => {
		const { draw, rgba } = fixture();
		const options = {
			sequenceId: "repeat",
			effects: [{ ...preset({ name: "幻影" }), layerIndex: 0 }],
		};
		await draw(options);
		options.effects[0].frame = 1;
		const pixels = await draw(options);
		const expected = pixels.slice();
		pixels.fill(255);
		expect(await draw(options)).toEqual(expected);
		const changed = rgba.slice();
		changed[0] += 1;
		await expect(draw({ ...options, rgba: changed })).rejects.toThrow(
			"QCUT_EFFECT_REPLAY_REQUIRED_1"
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
