// @vitest-environment node
import { describe, expect, it } from "vitest";
import { HAIR_LIGHTNING } from "../qcut-independent-effect/face-hair-lightning-preset.js";
import {
	lightningSettings,
	lightningShader,
} from "../qcut-independent-effect/face-hair-lightning.js";
import { streamIndex } from "../qcut-independent-effect/seek-stream.js";
import { segmentLayout } from "../qcut-independent-effect/segment-stream.js";
import { effectControls } from "../qcut-independent-effect/profiles.js";
import { MASK_PROFILES } from "../qcut-independent-effect/face-mask-presets.js";

describe("hair-aware lightning", () => {
	it("registers the complete animation and sprite camera without a portrait matte", () => {
		expect(
			MASK_PROFILES.find((item) => item.effectId === HAIR_LIGHTNING.effectId)
		).toBe(HAIR_LIGHTNING);
		expect(HAIR_LIGHTNING).toMatchObject({
			layout: "hair-lightning",
			projection: "sprite",
			requiresMatte: false,
		});
		expect(HAIR_LIGHTNING.streams[0].strips[0]).toMatchObject({
			width: 800,
			height: 800,
			startIndex: 0,
			frames: 40,
			digits: 2,
		});
		expect(segmentLayout({ width: 480, height: 640, mode: "hair" })).toEqual({
			width: 128,
			height: 176,
			stream: true,
		});
	});
	it("maps the four scalar controls and seeks the 30 fps sequence on the scene clock", () => {
		const controls = effectControls({ profile: HAIR_LIGHTNING }).map(
			({ defaultValue }) => defaultValue
		);
		const settings = lightningSettings({ controls });
		expect(settings).toEqual({ hue: 0, speed: 0.4, opacity: 1, grade: 0.7 });
		// A 3.5 s seek lands on frame 1 after wrapping the float32 duration.
		const fps = HAIR_LIGHTNING.streams[0].fps;
		expect(
			[0, 0.25, 0.5, 1, 1.75, 3.5].map((seconds) =>
				streamIndex({ seconds, fps, frames: 40, speed: settings.speed })
			)
		).toEqual([0, 3, 6, 12, 21, 1]);
		expect(lightningSettings({ controls: [1, 0, 0.2, 0] })).toEqual({
			hue: 1,
			speed: 0,
			opacity: 0.2,
			grade: 0,
		});
		expect(() => lightningSettings({ controls: [0, 0, 0] })).toThrow();
		expect(() => lightningSettings({ controls: [0, NaN, 0, 1] })).toThrow();
	});
	it("samples the model's hair probability independently of the facial mask and skin channel", () => {
		const source = lightningShader({
			bytes: Buffer.from(
				"varying vec2 v_uv0; varying vec2 v_uv1; void main () {float mask=(1.-hair.a)*(1.-face.g);}"
			),
		});
		expect(source).toContain("(1.-hair.r)*(1.-face.g)");
		expect(source).toContain("varScreenCoord*.5+.5");
		expect(source).toContain("1.-varTexcoord0.y");
		expect(source).toContain("if(!gl_FrontFacing)discard;");
	});
});
