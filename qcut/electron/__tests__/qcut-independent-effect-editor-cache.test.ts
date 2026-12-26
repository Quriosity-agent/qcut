// @vitest-environment node
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { createEditorEffectRenderer } from "../qcut-independent-effect/editor.js";
import { SEEK_PLAYER_PRESETS } from "../qcut-independent-effect/seek-player-presets.js";
import { TRIGGER_PROFILES } from "../qcut-independent-effect/body-trigger-presets.js";
import { PLATE_PRESETS } from "../qcut-independent-effect/plate-presets.js";
import { openEffectSession } from "../qcut-independent-effect/session.js";
import type { IndependentEffectFrameRequest } from "../jianying-effect/jianying-effect-contract.js";

vi.mock("../qcut-independent-effect/session.js", () => ({
	openEffectSession: vi.fn(),
}));
vi.mock("../qcut-independent-effect/vignette-asset.js", () => ({
	discoverIndependentEffects: vi.fn(),
}));

function fixture() {
	const renderer = createEditorEffectRenderer();
	const opened: string[] = [];
	const closed: number[] = [];
	const drawn: number[] = [];
	const live = new Set<number>();
	let peak = 0;
	const close = vi.fn(async () => {});
	const draw = vi.fn<({ spectrum }: { spectrum?: Float32Array }) => void>();
	vi.mocked(openEffectSession).mockImplementation(async ({ settings }) => {
		const id = opened.push(settings.definition.effectId);
		live.add(id);
		peak = Math.max(peak, live.size);
		return {
			draw: ({ input, spectrum }) => {
				drawn.push(id);
				draw({ spectrum });
				return input;
			},
			close: async () => {
				await close();
				closed.push(id);
				live.delete(id);
			},
		};
	});
	onTestFinished(async () => {
		await renderer.dispose();
		vi.mocked(openEffectSession).mockReset();
		vi.useRealTimers();
	});
	const frame = ({
		effects,
		width = 2,
		height = 2,
	}: {
		effects: IndependentEffectFrameRequest["effects"];
		width?: number;
		height?: number;
	}) =>
		renderer.frame({
			request: {
				effects,
				width,
				height,
				rgba: new Uint8Array(width * height * 4),
				frameRate: 30,
			},
		});
	return {
		frame,
		opened,
		closed,
		drawn,
		live,
		renderer,
		close,
		draw,
		peak: () => peak,
	};
}

const singlePlates = PLATE_PRESETS.filter(
	({ behind, underlay, kind }) => !behind && !underlay && kind !== "bat-flight"
);
const pairedPlates = PLATE_PRESETS.filter(({ behind }) => Boolean(behind));

function plates({
	count = 4,
	frame = 0,
}: {
	count?: number;
	frame?: number;
} = {}) {
	return Array.from({ length: count }, (_, index) => {
		const { effectId, packageHash } = singlePlates[index % singlePlates.length];
		return {
			effectId: "jy-effect-" + effectId,
			packageHash,
			frame,
			durationSeconds: 3,
		};
	});
}

describe("independent editor session cache", () => {
	it("drops the previous tracking session when the same video restarts at frame zero", async () => {
		const { renderer, closed, drawn } = fixture();
		const { effectId, packageHash } = TRIGGER_PROFILES[0];
		const render = ({ frame }: { frame: number }) =>
			renderer.frame({
				request: {
					width: 2,
					height: 2,
					rgba: new Uint8Array(16),
					frameRate: 24,
					sequenceId: "restart",
					effects: [
						{
							effectId: "jy-effect-" + effectId,
							packageHash,
							layerIndex: 0,
							frame,
							durationSeconds: 3,
						},
					],
				},
			});
		await render({ frame: 0 });
		await render({ frame: 1 });
		await render({ frame: 0 });
		expect(drawn).toEqual([1, 1, 2]);
		expect(closed).toEqual([1]);
		expect(
			vi.mocked(openEffectSession).mock.calls.at(-1)?.[0].forwardOnly
		).toBe(true);
	});

	it("passes a validated spectrum through both still and timeline draws", async () => {
		const { renderer, draw } = fixture();
		const { effectId, packageHash } = SEEK_PLAYER_PRESETS[0];
		const render = ({
			still,
			spectrum,
		}: {
			still: boolean;
			spectrum: Float32Array;
		}) =>
			renderer.frame({
				request: {
					width: 2,
					height: 2,
					rgba: new Uint8Array(16),
					frameRate: 30,
					still,
					effects: [
						{
							effectId: "jy-effect-" + effectId,
							packageHash,
							frame: 0,
							durationSeconds: 2,
							spectrum,
						},
					],
				},
			});
		const spectrum = new Float32Array(47).fill(0.25);
		await render({ still: true, spectrum });
		await render({ still: false, spectrum });
		expect(draw.mock.calls).toEqual([[{ spectrum }], [{ spectrum }]]);
		expect(() => render({ still: true, spectrum: spectrum.slice(1) })).toThrow(
			/player audio/
		);
		expect(() =>
			render({ still: false, spectrum: new Float32Array(47).fill(Number.NaN) })
		).toThrow(/player audio/);
		expect(draw).toHaveBeenCalledTimes(2);
	});

	it("warms four distinct decoders once and preserves layer order on queued frames", async () => {
		const { frame, opened, closed, drawn, renderer } = fixture();
		await Promise.all([
			frame({ effects: plates() }),
			frame({ effects: plates({ frame: 1 }) }),
			frame({ effects: plates({ frame: 2 }).reverse() }),
		]);
		expect(opened).toHaveLength(4);
		expect(new Set(opened).size).toBe(4);
		expect(drawn).toEqual([1, 2, 3, 4, 1, 2, 3, 4, 4, 3, 2, 1]);
		expect(closed).toEqual([]);
		await renderer.dispose();
		expect(closed).toEqual([1, 2, 3, 4]);
	});
	it("deduplicates identical settings and closes the replaced decoder before opening its replacement", async () => {
		const { frame, opened, closed, peak, drawn } = fixture();
		const effects = plates();
		await frame({ effects: [...effects, effects[0]] });
		await frame({
			effects: [
				{
					...effects[0],
					adjustValues: [{ key: "effects_adjust_speed", value: 0.5 }],
				},
				...effects.slice(1),
			],
		});
		expect(opened).toHaveLength(5);
		expect(peak()).toBe(4);
		expect(drawn).toEqual([1, 2, 3, 4, 1, 5, 2, 3, 4]);
		expect(closed).toEqual([1]);
	});
	it("streams overflow through a single slot while retaining the same decoders across reordering", async () => {
		const { frame, opened, closed, live, peak } = fixture();
		const effects = plates({ count: 32 }).map((item, i) => ({
			...item,
			adjustValues: [{ key: "effects_adjust_speed", value: i / 32 }],
		}));
		await frame({ effects });
		await frame({ effects: effects.reverse() });
		expect(opened).toHaveLength(32 + 29);
		expect(closed).toHaveLength(58);
		expect(peak()).toBe(4);
		expect([...live]).toEqual([1, 2, 3]);
	});
	it("reserves two transient slots when a 32-layer stack includes a video matte", async () => {
		const { frame, opened, closed, live, peak } = fixture();
		const mask = pairedPlates.find(({ kind }) => kind === "retro-tv");
		if (!mask) throw new Error("Missing television matte");
		const effects = plates({ count: 32 }).map((item, i) => ({
			...item,
			adjustValues: [{ key: "effects_adjust_speed", value: i / 32 }],
		}));
		effects[31] = {
			...effects[31],
			effectId: "jy-effect-" + mask.effectId,
			packageHash: mask.packageHash,
		};
		await frame({ effects });
		await frame({ effects: effects.reverse() });
		expect(opened).toHaveLength(32 + 30);
		expect(closed).toHaveLength(60);
		expect(peak()).toBe(3);
		expect([...live]).toEqual([1, 2]);
	});
	it.each(
		pairedPlates
	)("counts both workers of $kind even when transient", async ({
		effectId,
		packageHash,
	}) => {
		const { frame, opened, live, peak } = fixture();
		const effects = [
			...plates({ count: 3 }),
			{
				effectId: "jy-effect-" + effectId,
				packageHash,
				frame: 0,
				durationSeconds: 3,
			},
		];
		await frame({ effects });
		expect([...live]).toEqual([1, 2]);
		await frame({ effects: effects.reverse() });
		expect(peak()).toBe(3);
		expect(opened).toHaveLength(6);
	});
	it("reserves the extra RGBA frame of an underlay at 4K", async () => {
		const { frame, peak, live } = fixture();
		const layer = PLATE_PRESETS.find((p) => p.underlay);
		if (!layer) throw new Error("Missing plate underlay");
		await frame({
			effects: [
				...plates({ count: 1 }),
				{
					effectId: "jy-effect-" + layer.effectId,
					packageHash: layer.packageHash,
					frame: 0,
					durationSeconds: 3,
				},
			],
			width: 4096,
			height: 4096,
		});
		expect(peak()).toBe(1);
		expect(live.size).toBe(0);
	});
	it("narrows the working set when full-size plate frames reach the memory budget", async () => {
		const { frame, peak, live } = fixture();
		await frame({ effects: plates(), width: 4096, height: 4096 });
		expect(peak()).toBe(2);
		expect(live.size).toBe(1);
	});
	it("closes failed transient and retained sessions before the next queued frame", async () => {
		const { frame, draw, live, closed } = fixture();
		draw
			.mockImplementationOnce(() => {})
			.mockImplementationOnce(() => {})
			.mockImplementationOnce(() => {})
			.mockImplementationOnce(() => {
				throw new Error("bad frame");
			});
		const first = frame({ effects: plates({ count: 5 }) });
		const second = frame({ effects: plates() });
		await expect(first).rejects.toThrow("bad frame");
		await second;
		expect(closed).toEqual([4, 1, 2, 3]);
		expect([...live]).toEqual([5, 6, 7, 8]);
	});
	it("waits for asynchronous idle cleanup before disposal completes", async () => {
		vi.useFakeTimers();
		const { frame, close, renderer, closed } = fixture();
		let finish = () => {};
		close.mockImplementationOnce(
			() =>
				new Promise<void>((resolve) => {
					finish = resolve;
				})
		);
		await frame({ effects: plates({ count: 1 }) });
		await vi.advanceTimersByTimeAsync(10_000);
		expect(close).toHaveBeenCalledTimes(1);
		const done = vi.fn();
		const disposed = renderer.dispose().then(done);
		await vi.advanceTimersByTimeAsync(0);
		expect(done).not.toHaveBeenCalled();
		finish();
		await disposed;
		expect(closed).toEqual([1]);
	});
});
