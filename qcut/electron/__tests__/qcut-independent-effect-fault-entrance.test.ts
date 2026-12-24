// @vitest-environment node
import { describe, it, expect } from "vitest";
import { faultTiming } from "../qcut-independent-effect/layer-fault-entrance.js";
import { LAYER_SEQUENCED_PRESETS } from "../qcut-independent-effect/layer-sequenced-presets.js";
import { isSequenced } from "../qcut-independent-effect/layer-sequenced.js";

function frame({
	seconds,
	duration = 120,
}: {
	seconds: number;
	duration?: number;
}) {
	return { seconds, duration, time: seconds };
}
const animation = Buffer.from(
	'local ae_keyframes={["LumiAnimSeqLoadAndCrop_4749-effect0#seqTime#number"]={{{.166666667,.166666667,.833333333,.833333333},{0,60},{{0},{60}},{6417},{1}}}}'
);

describe("displacement and embossed opening", () => {
	it("pins the indexed strips and their distinct origins", () => {
		const preset = LAYER_SEQUENCED_PRESETS.find(
			(p) => p.kind === "fault-entrance"
		);
		expect(isSequenced("fault-entrance")).toBe(true);
		expect(
			preset?.streams.map((s) => [s.fps, s.paletteAlpha, s.strips[0].frames])
		).toEqual([90, 151, 151, 151, 21].map((n) => [30, true, n]));
		expect(preset?.streams[4].strips[0].startIndex).toBe(10);
		expect(preset?.animation.sha256).toMatch(/^[0-9a-f]{64}$/);
	});
	it("retimes all five inputs together, wrapping only the short matte at tick 21", () => {
		const { images } = faultTiming({ animation, speed: 0.42 });
		const sample = ({ j }: { j: number }) => images(frame({ seconds: j / 24 }));
		expect(sample({ j: 0 })).toEqual([0, 0, 0, 0, 0]);
		expect(sample({ j: 21 })).toEqual([29, 29, 29, 29, 8]);
		expect(sample({ j: 1 })).toEqual([1, 1, 1, 1, 1]);
		expect(sample({ j: 21 })).toEqual([29, 29, 29, 29, 8]);
	});
	it("closes the bevel with inclusive microsecond boundaries without hiding the underlying image", () => {
		const { active, at } = faultTiming({ animation });
		expect(
			[0.399999, 0.3999996, 0.4, 1.24, 1.240001].map((seconds) =>
				active(frame({ seconds }))
			)
		).toEqual([false, true, true, true, false]);
		expect(at(frame({ seconds: 2 })).time).toBe(0);
	});
	it("releases displacement in clip time even at double speed", () => {
		const { at } = faultTiming({ animation, speed: 1 });
		expect(at(frame({ seconds: 2.75, duration: 1 }))).toEqual({
			time: 1.5,
			fade: 0.5,
		});
		expect(at(frame({ seconds: 2.75, duration: 5 })).fade).toBe(1);
		expect(at(frame({ seconds: 5.01, duration: 5 })).fade).toBe(0);
	});
	it("requires a valid authored timing track", () => {
		expect(() =>
			faultTiming({ animation: Buffer.from("local ae_keyframes={}") })
		).toThrow();
	});
});
