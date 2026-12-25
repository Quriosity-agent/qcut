// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createEditorEffectRenderer } from "../qcut-independent-effect/editor.js";
import { TEMPLATE_PROFILES } from "../qcut-independent-effect/multi-input-plan.js";
import { TEMPLATE_ASSETS } from "../qcut-independent-effect/multi-input-assets.js";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles.js";

const draw = vi.hoisted(() =>
	vi.fn(
		({ input, slots }: { input: Uint8Array; slots?: readonly Uint8Array[] }) =>
			slots?.[1] ?? input
	)
);
const open = vi.hoisted(() =>
	vi.fn(async () => ({ draw, close: async () => {} }))
);
vi.mock("../qcut-independent-effect/session.js", () => ({
	openEffectSession: open,
}));
vi.mock("../jianying-effect/catalog.js", () => ({
	qcutManagedEffectPackageRoot: () => null,
}));

function request({
	slots,
	name = "立方向下",
}: {
	slots?: Uint8Array[];
	name?: string;
}) {
	const definition = independentEffectLibrary().effects.find(
		(p) => p.name === name
	);
	if (!definition) throw new Error("Missing effect");
	return {
		width: 1,
		height: 1,
		frameRate: 24,
		rgba: new Uint8Array(4),
		effects: [
			{
				effectId: definition.id,
				packageHash: definition.packageHash,
				durationSeconds: 4,
				frame: 1,
				slots,
			},
		],
	};
}
function planes({ second = 2 } = {}) {
	return [1, second, 3, 4].map((v) => new Uint8Array([v, 0, 0, 255]));
}
describe("multi-input editor", () => {
	it("requires full local manifests and keeps access and slider counts", () => {
		const templates = new Set(TEMPLATE_PROFILES.map((p) => p.effectId));
		expect(templates.size).toBe(14);
		expect(new Set(Object.keys(TEMPLATE_ASSETS))).toEqual(templates);
		const unavailable = independentEffectLibrary().effects.filter((p) =>
			templates.has(p.effectId)
		);
		expect(unavailable).toHaveLength(14);
		expect(unavailable.every((p) => !p.supported && !p.installed)).toBe(true);
		const enabled = independentEffectLibrary({ templates }).effects;
		for (const p of TEMPLATE_PROFILES) {
			const item = enabled.find((entry) => entry.effectId === p.effectId);
			expect(item).toMatchObject({
				access: "vip",
				installed: true,
				supported: true,
				packageHash: p.packageHash,
				defaultDurationMs: p.defaultDurationMs,
			});
			expect(item?.adjustParameters).toHaveLength(
				p.fill === "offset" ? p.count : 1
			);
			const assets = TEMPLATE_ASSETS[p.effectId];
			expect(assets.video?.file).toBe(p.overlay?.file);
			for (const file of [
				assets.data,
				...assets.images,
				...assets.shaders,
				...(assets.video ? [assets.video] : []),
			]) {
				expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
				expect(file.size).toBeGreaterThan(0);
				expect(file.file).not.toMatch(/(^\/|\.\.)/);
			}
		}
	});
	it("rejects forged, incomplete, sparse, and malformed input before queueing", async () => {
		const editor = createEditorEffectRenderer();
		try {
			for (const slots of [
				planes().slice(1),
				[...planes(), new Uint8Array(4)],
				Array<Uint8Array>(4),
				[new Uint8Array(3), ...planes().slice(1)],
			]) {
				expect(() => editor.frame({ request: request({ slots }) })).toThrow(
					/template input/i
				);
			}
			expect(() =>
				editor.frame({ request: request({ slots: planes(), name: "镜像" }) })
			).toThrow(/template input/i);
			expect(() =>
				editor.frame({
					request: { ...request({ slots: planes() }), still: true },
				})
			).toThrow();
		} finally {
			await editor.dispose();
		}
	});
	it("reuses the renderer but rebinds auxiliary images on a second request at the same timestamp", async () => {
		const editor = createEditorEffectRenderer();
		open.mockClear();
		draw.mockClear();
		try {
			const first = await editor.frame({
				request: request({ slots: planes() }),
			});
			const next = await editor.frame({
				request: request({ slots: planes({ second: 9 }) }),
			});
			expect(first[0]).toBe(2);
			expect(next[0]).toBe(9);
			expect(open).toHaveBeenCalledTimes(1);
			expect(draw).toHaveBeenCalledTimes(2);
		} finally {
			await editor.dispose();
		}
	});
});
