// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	createFilterLabNativeFrameRenderer,
	type FilterLabNativeRenderPlan,
} from "../native-pipeline/filters/filter-lab-native-frame-renderer.js";
import { createIndependentFilterSession } from "../qcut-independent-filter/session.js";
import { INDEPENDENT_GRAPH_PROFILES } from "../qcut-independent-filter/graph-profiles.js";
import { HYBRID_DUAL_PROFILES } from "../qcut-independent-filter/graph-profiles-dual.js";
import type { FilterSkinProvider } from "../qcut-independent-filter/skin-provider.js";
import {
	type IndependentFilterResult,
	QCUT_FOG_RESOURCE,
	QCUT_FOG_VERSION,
} from "../qcut-independent-filter/contract.js";

vi.mock("../qcut-independent-filter/session.js", async (original) => ({
	...(await original<typeof import("../qcut-independent-filter/session.js")>()),
	createIndependentFilterSession: vi.fn(),
}));
const plan: FilterLabNativeRenderPlan = {
	kind: "native",
	mode: "qcut-metal",
	lutPath: "/local/filter.png",
	evidence: {
		resourceId: QCUT_FOG_RESOURCE,
		version: QCUT_FOG_VERSION,
		title: "Fog",
		implementation: "shader",
		verification: "unverified",
		intensity: 50,
		backend: "qcut-metal",
		fidelity: "native-local",
	},
};
const render = vi.fn(
	async (): Promise<IndependentFilterResult> => ({
		provider: "qcut-metal-fog-v1" as const,
		resourceId: QCUT_FOG_RESOURCE,
		width: 1,
		height: 1,
		rgba: new Uint8Array([90, 80, 70, 255]),
	})
);
const dispose = vi.fn(async () => {});
beforeEach(() => {
	vi.clearAllMocks();
	vi.mocked(createIndependentFilterSession).mockResolvedValue({
		render,
		dispose,
	});
});
function renderer({
	plans = [plan],
	signal = new AbortController().signal,
}: {
	plans?: FilterLabNativeRenderPlan[];
	signal?: AbortSignal;
} = {}) {
	return createFilterLabNativeFrameRenderer({
		plans,
		isImage: false,
		media: { width: 1, height: 1, frameRate: 30, duration: 1, hasAudio: false },
		signal,
	});
}

function dualPlan({
	maskProvider,
	intensity = 50,
}: {
	maskProvider?: FilterSkinProvider;
	intensity?: number;
}): FilterLabNativeRenderPlan {
	const profile = HYBRID_DUAL_PROFILES[0];
	const cube = { size: 2, values: new Float32Array(24) };
	return {
		kind: "native",
		mode: "qcut-metal-graph",
		graph: { profile, cube, skinCube: cube },
		evidence: {
			...plan.evidence,
			implementation: "dual-lut",
			resourceId: profile.resourceId,
			version: profile.version,
			maskProvider,
			intensity,
		},
	};
}

describe("dual LUT skin mask evidence", () => {
	const rgba = Buffer.from([10, 20, 30, 128]);
	const frame: IndependentFilterResult = {
		resourceId: HYBRID_DUAL_PROFILES[0].resourceId,
		provider: "qcut-metal-graph-v1",
		width: 1,
		height: 1,
		rgba: new Uint8Array([90, 80, 70, 255]),
	};
	it.each([
		"qcut-onnx-skin-v1",
		"jianying-local-skin-v1",
	] as const)("requires %s on every rendered frame", async (maskProvider) => {
		const other =
			maskProvider === "qcut-onnx-skin-v1"
				? "jianying-local-skin-v1"
				: "qcut-onnx-skin-v1";
		const frames = renderer({ plans: [dualPlan({ maskProvider })] });
		render
			.mockResolvedValueOnce({ ...frame, maskProvider })
			.mockResolvedValueOnce({ ...frame, maskProvider: other });
		try {
			expect(Array.from(await frames.renderFrame({ rgba, index: 0 }))).toEqual([
				90, 80, 70, 128,
			]);
			await expect(frames.renderFrame({ rgba, index: 1 })).rejects.toThrow(
				`Expected ${maskProvider}, received ${other}`
			);
		} finally {
			await frames.dispose();
		}
		expect(dispose).toHaveBeenCalledTimes(1);
	});
	it("rejects missing provider evidence before starting the host", async () => {
		const frames = renderer({ plans: [dualPlan({})] });
		try {
			await expect(frames.renderFrame({ rgba, index: 0 })).rejects.toThrow(
				"missing its skin mask provider"
			);
			expect(createIndependentFilterSession).not.toHaveBeenCalled();
		} finally {
			await frames.dispose();
		}
	});
	it("rejects a missing frame provider before continuing a filter stack", async () => {
		const frames = renderer({
			plans: [dualPlan({ maskProvider: "qcut-onnx-skin-v1" }), plan],
		});
		render.mockResolvedValueOnce(frame);
		try {
			await expect(frames.renderFrame({ rgba, index: 0 })).rejects.toThrow(
				"received none"
			);
			expect(createIndependentFilterSession).toHaveBeenCalledTimes(1);
		} finally {
			await frames.dispose();
		}
	});
	it("accepts a zero-strength passthrough without running a mask provider", async () => {
		const frames = renderer({ plans: [dualPlan({ intensity: 0 })] });
		render.mockResolvedValueOnce({ ...frame, rgba });
		try {
			expect(Array.from(await frames.renderFrame({ rgba, index: 0 }))).toEqual(
				Array.from(rgba)
			);
		} finally {
			await frames.dispose();
		}
	});
});
describe("independent CLI frame adapter", () => {
	it("starts a graph session with graph data and keeps intensity inside its passes", async () => {
		const profile = INDEPENDENT_GRAPH_PROFILES[0];
		const graph = {
			profile,
			cube: {
				size: 2,
				values: new Float32Array(24),
				domainMin: [0, 0, 0] as [number, number, number],
				domainMax: [1, 1, 1] as [number, number, number],
			},
		};
		const frames = createFilterLabNativeFrameRenderer({
			plans: [
				{
					...plan,
					mode: "qcut-metal-graph",
					graph,
					evidence: {
						...plan.evidence,
						resourceId: profile.resourceId,
						version: profile.version,
					},
				},
			],
			isImage: false,
			media: {
				width: 1,
				height: 1,
				frameRate: 30,
				duration: 1,
				hasAudio: false,
			},
			signal: new AbortController().signal,
		});
		try {
			const output = await frames.renderFrame({
				rgba: Buffer.from([10, 20, 30, 128]),
				index: 0,
			});
			expect(createIndependentFilterSession).toHaveBeenCalledWith({
				graph,
				identity: { resourceId: profile.resourceId, version: profile.version },
			});
			expect(Array.from(output)).toEqual([90, 80, 70, 128]);
			expect(render).toHaveBeenCalledWith(
				expect.objectContaining({ intensity: 50 })
			);
		} finally {
			await frames.dispose();
		}
	});
	it("applies intensity exactly once and preserves source alpha", async () => {
		const frames = renderer();
		const rgba = await frames.renderFrame({
			rgba: Buffer.from([10, 20, 30, 128]),
			index: 1,
		});
		expect(Array.from(rgba)).toEqual([90, 80, 70, 128]);
		expect(render).toHaveBeenCalledWith(
			expect.objectContaining({ intensity: 50, version: QCUT_FOG_VERSION })
		);
		await frames.dispose();
		await frames.dispose();
		expect(dispose).toHaveBeenCalledTimes(1);
		await expect(
			frames.renderFrame({ rgba: Buffer.alloc(4), index: 2 })
		).rejects.toThrow("disposed");
	});
	it("disposes a host that finishes starting after cancellation", async () => {
		let complete: (
			value: Awaited<ReturnType<typeof createIndependentFilterSession>>
		) => void = () => {};
		vi.mocked(createIndependentFilterSession).mockReturnValue(
			new Promise((resolve) => {
				complete = resolve;
			})
		);
		const controller = new AbortController();
		const frames = renderer({ signal: controller.signal });
		const frame = frames.renderFrame({ rgba: Buffer.alloc(4), index: 0 });
		controller.abort();
		await frames.dispose();
		complete({ render, dispose });
		await expect(frame).rejects.toThrow();
		expect(dispose).toHaveBeenCalledTimes(1);
		expect(render).not.toHaveBeenCalled();
	});
});
