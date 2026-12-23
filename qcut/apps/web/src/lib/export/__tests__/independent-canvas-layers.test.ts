import { afterEach, describe, expect, it, vi } from "vitest";
import type { RenderContext } from "../export-engine-renderer";
import { independentCanvasLayers } from "../independent-canvas-layers";
import { hasIndependentClipEffects } from "../independent-canvas-effects";

const effect = {
	engine: "qcut-independent",
	enabled: true,
	presetId: "jy-effect-layers",
	packageHash: "b".repeat(32),
	duration: 2,
};
const range = { startTime: 0, duration: 2 };

function setup({
	attached = false,
	target,
	global = false,
}: {
	attached?: boolean;
	target?: string;
	global?: boolean;
} = {}) {
	const back = {
		id: "background",
		type: "media",
		...range,
		effects: attached ? [effect] : [],
	};
	const front = { id: "foreground", type: "media", ...range };
	const region = {
		id: "region",
		type: "effect",
		...range,
		effect,
		targetElementId: target,
	};
	const elements = [
		back,
		front,
		...(attached ? [] : [region]),
		...(global
			? [{ ...region, id: "global", targetElementId: undefined }]
			: []),
	];
	const tracks = [{ id: "t", type: "media", elements }];
	const data = new Uint8ClampedArray([4, 8, 9, 0, 1, 2, 3, 128]);
	const layer = {
		canvas: { width: 2, height: 1 },
		save: vi.fn(),
		restore: vi.fn(),
		clearRect: vi.fn(),
		getImageData: () => ({ data }),
		putImageData: vi.fn(),
	};
	const main = {
		drawImage: vi.fn(),
		getImageData: () => ({ data: new Uint8ClampedArray(8).fill(7) }),
		putImageData: vi.fn(),
	};
	vi.stubGlobal("document", {
		createElement: () => ({ getContext: () => layer }),
	});
	const render = vi.fn(async ({ rgba }: { rgba: Uint8Array }) =>
		new Uint8Array(rgba.length).fill(255)
	);
	vi.stubGlobal("electronAPI", {
		jianyingEffects: { independentFrame: render },
	});
	const context = {
		tracks,
		canvas: { width: 2, height: 1 },
		ctx: main,
		fps: 24,
		independentSequenceScope: {},
	} as unknown as RenderContext;
	return { context, data, main, render, layer };
}
afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});
describe("independent effect composition", () => {
	it.each([
		{ attached: true },
		{ target: "background" },
	])("isolates a targeted layer before adding the foreground", async (options) => {
		const { context, layer, data, main, render } = setup(options);
		const frame = independentCanvasLayers({ context, currentTime: 0 });
		expect(hasIndependentClipEffects({ tracks: context.tracks })).toBe(true);
		const draw = vi.fn(async (_context: RenderContext) => {});
		await frame?.draw({ elementId: "background", render: draw });
		expect(draw.mock.calls[0][0].ctx).toBe(layer);
		expect([...data]).toEqual([255, 255, 255, 0, 255, 255, 255, 128]);
		expect(main.drawImage).toHaveBeenCalledWith(layer.canvas, 0, 0);
		await frame?.draw({ elementId: "foreground", render: draw });
		expect(draw.mock.calls[1][0]).toBe(context);
		await frame?.finish();
		expect(render).toHaveBeenCalledTimes(1);
		expect(main.putImageData).not.toHaveBeenCalled();
	});
	it("retains layer slots and a common sequence across clip and global draws", async () => {
		const { context, main, render } = setup({ attached: true, global: true });
		const frame = independentCanvasLayers({
			context,
			currentTime: 0.5,
			sequenceId: "replay",
		});
		await frame?.draw({ elementId: "background", render: async () => {} });
		await frame?.finish();
		for (const layerIndex of [0, 1]) {
			expect(render).toHaveBeenNthCalledWith(
				layerIndex + 1,
				expect.objectContaining({
					sequenceId: "replay",
					effects: [expect.objectContaining({ layerIndex, frame: 12 })],
				})
			);
		}
		expect(main.putImageData).toHaveBeenCalledTimes(1);
	});
	it("skips missing targets and retains full-frame regions", async () => {
		const { context, render } = setup({ target: "missing" });
		await independentCanvasLayers({ context, currentTime: 0.5 })?.finish();
		expect(render).not.toHaveBeenCalled();
		expect(
			independentCanvasLayers({ context, currentTime: 2 })
		).toBeUndefined();
		const global = setup();
		expect(hasIndependentClipEffects({ tracks: global.context.tracks })).toBe(
			false
		);
		await independentCanvasLayers({
			context: global.context,
			currentTime: 0.5,
		})?.finish();
		expect(global.main.putImageData).toHaveBeenCalledTimes(1);
	});
	it("leaves the composed picture untouched on failure", async () => {
		const { context, render, main } = setup({ attached: true });
		render.mockRejectedValueOnce(new Error("lost renderer"));
		const plan = independentCanvasLayers({ context, currentTime: 0 });
		await expect(
			plan?.draw({ elementId: "background", render: async () => {} })
		).rejects.toThrow("lost renderer");
		expect(main.drawImage).not.toHaveBeenCalled();
	});
});
