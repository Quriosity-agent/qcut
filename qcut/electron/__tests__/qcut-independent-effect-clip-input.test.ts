import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
	effectClipInputs,
	templateInputCount,
} from "../qcut-independent-effect/clip-input";
import { MULTI_INPUT_PRESETS } from "../qcut-independent-effect/multi-input-presets";
import { independentEffectLibrary } from "../qcut-independent-effect/profiles";
import { renderIndependentEffect } from "../qcut-independent-effect/render";

const library = independentEffectLibrary();
const definition = library.effects.find(
	({ effectId }) => effectId === MULTI_INPUT_PRESETS[0].effectId
)!;
const options = {
	definition,
	inputPath: "a.mp4",
	width: 2,
	height: 2,
	first: 4,
	end: 28,
	frameRate: 24,
};
describe("independent clip input routing", () => {
	test("uses the primary alone for clips with no explicit extra inputs", () => {
		const main = effectClipInputs(options);
		expect(main.args).not.toContain("-filter_complex");
		expect(main.args.join(" ")).not.toContain("tpad");
		const rgba = Buffer.alloc(16);
		expect(main.unpack({ rgba }).input).toBe(rgba);
		expect(main.unpack({ rgba }).slots).toBeUndefined();
		const still = effectClipInputs({ ...options, inputPath: "a.PNG" });
		expect(still.args.join(" ")).toMatch(
			/trim=end_frame=1,tpad=.*fps=24.*trim=end_frame=28/
		);
	});
	test("binds every template in declared order while sharing repeated source planes", () => {
		for (const template of MULTI_INPUT_PRESETS) {
			expect(templateInputCount(template)).toBe(template.count);
			const extras = Array.from({ length: template.count - 1 }, (_, i) =>
				i % 2 ? "c.png" : "b.mov"
			);
			const plan = effectClipInputs({
				...options,
				definition: template,
				effectInputs: extras,
			});
			expect(plan.frameBytes).toBe(48);
			expect(plan.args.filter((arg) => arg === "-i")).toHaveLength(3);
			expect(plan.args.join(" ")).toContain("tpad=start=4:start_mode=clone");
			expect(plan.args.join(" ")).toContain("vstack=inputs=3:shortest=1");
			const rgba = Buffer.concat([
				Buffer.alloc(16, 1),
				Buffer.alloc(16, 2),
				Buffer.alloc(16, 3),
			]);
			const { input, slots } = plan.unpack({ rgba });
			expect(slots?.[0]).toBe(input);
			expect(slots?.map((plane) => plane[0])).toEqual([
				1,
				...extras.map((file) => (file === "c.png" ? 3 : 2)),
			]);
			expect(slots?.every((plane) => plane.buffer === rgba.buffer)).toBe(true);
			expect(() => plan.unpack({ rgba: Buffer.alloc(47) })).toThrow(
				"Incomplete"
			);
		}
	});
	test("unbound slots use the primary, explicit repetitions use their own clock", () => {
		const plan = effectClipInputs({
			...options,
			effectInputs: [options.inputPath],
		});
		expect(plan.frameBytes).toBe(32);
		const { slots } = plan.unpack({ rgba: Buffer.alloc(32) });
		expect(slots?.[0]).toBe(slots?.[2]);
		expect(slots?.[1]).not.toBe(slots?.[0]);
	});
	test("rejects excess slots, invalid packages and oversized frames before decoding", () => {
		expect(() =>
			effectClipInputs({ ...options, effectInputs: Array(10).fill("b") })
		).toThrow("at most");
		expect(() =>
			effectClipInputs({
				...options,
				definition: { ...definition, packageHash: "other" },
				effectInputs: ["a"],
			})
		).toThrow("at most");
		expect(() => effectClipInputs({ ...options, effectInputs: [" "] })).toThrow(
			"Empty"
		);
		expect(() =>
			effectClipInputs({
				...options,
				width: 8192,
				height: 8192,
				effectInputs: ["b"],
			})
		).toThrow("memory");
	});
	test("force never replaces a secondary source", async () => {
		const dir = await mkdtemp(path.join(tmpdir(), "qcut-slot-"));
		try {
			const inputPath = path.join(dir, "a.mp4"),
				other = path.join(dir, "b.mp4");
			await Promise.all([
				writeFile(inputPath, "primary"),
				writeFile(other, "secondary"),
			]);
			await expect(
				renderIndependentEffect({
					...options,
					inputPath,
					outputPath: other,
					force: true,
					effectInputs: [other],
					startSeconds: 0,
					durationSeconds: 1,
					adjustValues: [],
				})
			).rejects.toThrow("overwrite");
			expect(await readFile(other, "utf8")).toBe("secondary");
		} finally {
			await rm(dir, { recursive: true, force: true });
		}
	});
});
