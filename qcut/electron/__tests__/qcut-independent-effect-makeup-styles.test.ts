import { describe, expect, it, vi } from "vitest";
import { join, resolve } from "node:path";
import {
	makeupMaterial,
	indexedSurface,
} from "../qcut-independent-effect/makeup-material.js";
import {
	makeupStyleRoot,
	needsMakeupStyles,
	styledPacket,
	styleCapture,
} from "../qcut-independent-effect/makeup-style-stream.js";
import { managedTrackerRoot } from "../qcut-independent-effect/tracker-paths.js";

vi.mock("../qcut-independent-effect/tracker-paths.js", () => ({
	managedTrackerRoot: vi.fn(),
}));

const primary = { points: [{ x: 34, y: 56 }], contour: Buffer.of(9) };
function packet({ count, styles }: { count: number; styles: number[] }) {
	const bytes = Buffer.alloc(9);
	bytes.writeFloatLE(count, 5);
	bytes.set(styles);
	return bytes;
}
const mesh = {
	packetSize: 4,
	decode: ({ bytes }: { bytes: Buffer }) =>
		bytes.readFloatLE(0) ? primary : null,
};

describe("Tracked makeup materials", () => {
	it("requires the private attribute pack only for authored selectors", () => {
		const layouts = {
			"face-look": ["gothic"],
			"face-festive": ["tree"],
			"face-expression-sticker": ["cute", "pearls"],
			"face-gloss": ["scar", "snow"],
		};
		for (const [kind, entries] of Object.entries(layouts)) {
			for (const layout of entries)
				expect(needsMakeupStyles({ profile: { kind, layout } })).toBe(true);
		}
		expect(
			needsMakeupStyles({ profile: { kind: "face-eye-makeup", booth: {} } })
		).toBe(true);
		for (const profile of [
			{ kind: "face-eye-makeup" },
			{ kind: "face-look", layout: "angel" },
			{ kind: "face-look", layout: "vampire" },
			{ kind: "face-gloss", layout: "tears" },
			{ kind: "face-festive", layout: "winter-hat" },
			{ kind: "face-expression" },
		]) {
			expect(needsMakeupStyles({ profile })).toBe(false);
		}
	});
	it("includes the age head and its worker dependencies in the tracker cache key", () => {
		const script = resolve(
			__dirname,
			"../..",
			"research/independent-beauty/research/effect_expression.py"
		);
		const resolved = {
			python: "python3",
			root: "runtime",
			script,
			files: [script],
			flags: ["--overlay-camera", "base"],
		};
		const plain = styleCapture({ ...mesh, resolved, enabled: false });
		expect(plain.packetSize).toBe(4);
		expect(plain.resolved).toBe(resolved);
		expect(managedTrackerRoot).not.toHaveBeenCalled();
		expect(() => styleCapture({ ...mesh, resolved, enabled: true })).toThrow(
			/effect-makeup/
		);
		const pack = resolve("test-attributes");
		vi.mocked(managedTrackerRoot).mockReturnValueOnce(pack);
		const styled = styleCapture({ ...mesh, resolved, enabled: true });
		expect(managedTrackerRoot).toHaveBeenLastCalledWith({
			feature: "effect-makeup",
		});
		expect(styled.resolved.flags).toEqual([
			...resolved.flags,
			"--makeup-styles",
			pack,
		]);
		expect(styled.resolved.files).toContain(
			join(pack, "effect-attribute-age-v1.npz")
		);
		expect(
			styled.resolved.files.some((path) =>
				path.endsWith("effect_makeup_styles.py")
			)
		).toBe(true);
		expect(styled.packetSize).toBe(9);
	});
	it("reuses the classifier from an existing cartoon installation", () => {
		const root = vi.mocked(managedTrackerRoot).mockClear();
		const legacy = resolve("cartoon");
		root.mockReturnValueOnce(undefined).mockReturnValueOnce(legacy);
		expect(makeupStyleRoot()).toBe(legacy);
		expect(root.mock.calls).toEqual([
			[{ feature: "effect-makeup" }],
			[{ feature: "effect-cartoon" }],
		]);
	});
	it("never combines a damaged dedicated pack with a legacy pack", () => {
		const root = vi.mocked(managedTrackerRoot).mockClear();
		root.mockImplementationOnce(() => {
			throw new Error("Incomplete effect model pack.");
		});
		expect(makeupStyleRoot()).toBeUndefined();
		expect(root).toHaveBeenCalledExactlyOnceWith({ feature: "effect-makeup" });
	});
	it("decodes the crowd count independently of the primary camera landmarks", () => {
		const { decode } = styledPacket(mesh);
		const styles = [2, 0, 1, 1, 2];
		expect(decode({ bytes: packet({ count: 5, styles }) })).toEqual({
			...primary,
			makeupStyles: styles,
		});
		expect(decode({ bytes: packet({ count: 0, styles: [] }) })).toBeNull();
		expect(
			decode({ bytes: packet({ count: 2, styles: [1, 0] }) })?.makeupStyles
		).toEqual([1, 0, 0, 0, 0]);
	});
	it("rejects stale routes, malformed counts and mismatched face results", () => {
		const { decode } = styledPacket(mesh);
		for (const count of [Number.NaN, -1, 0, 1, 2.5, 6]) {
			expect(() =>
				decode({ bytes: packet({ count, styles: [1, 2] }) })
			).toThrow(/slots/);
		}
		expect(() => decode({ bytes: packet({ count: 1, styles: [3] }) })).toThrow(
			/slots/
		);
		expect(() => decode({ bytes: Buffer.alloc(8) })).toThrow(/size/);
		const lost = styledPacket({ ...mesh, decode: () => null });
		expect(() =>
			lost.decode({ bytes: packet({ count: 1, styles: [1] }) })
		).toThrow(/subject/);
	});
	it("packs five independent mouth bits and applies separate iris and gloss gains", () => {
		const material = makeupMaterial({ layout: "booth" });
		const opened = [true, true, false, true, false];
		material.update({ styles: [1, 2, 1, 0, 2] });
		expect(material.clock({ opened })).toEqual([3, 5, 2, 1, 4]);
		expect(material.iris()).toEqual([0.75, 0.8, 0.75, 1, 0.8]);
		expect(material.gain({ index: 7 })).toContain("0.30");
		material.update({});
		expect(material.iris()).toEqual([1, 1, 1, 1, 1]);
		expect(material.clock({ opened })).toEqual([1, 1, 0, 1, 0]);
		expect(() => material.update({ styles: [1] })).toThrow(/routes/);
		expect(() => material.update({ styles: [2, 1, 0, 0, -1] })).toThrow(
			/routes/
		);
	});
	it("does not mix iris, eyelid and contour vertex offsets or snow shadow gains", () => {
		for (const vertices of [78, 174, 248]) {
			expect(indexedSurface({ vertices })).toContain(
				`faceIndex=gl_VertexID/${vertices};`
			);
		}
		const snow = makeupMaterial({ layout: "snow" });
		snow.update({ styles: [1, 2, 0, 0, 0] });
		expect(snow.overlay()).toEqual([0, 0.8, 1, 1, 1]);
		expect(snow.iris()).toEqual([0.3, 0.8, 1, 1, 1]);
		expect(makeupMaterial({ layout: "tree" }).gain({ index: 6 })).toContain(
			"0.65"
		);
		expect(makeupMaterial({ layout: "pearls" }).gain({ index: 4 })).toBe("1.");
	});
});
