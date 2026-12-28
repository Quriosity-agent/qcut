import { describe, expect, it } from "vitest";
import {
	beamProtection,
	beamShakeClock,
} from "../qcut-independent-effect/portrait-beam-shake.js";
import { PORTRAIT_BEAM_SHAKE } from "../qcut-independent-effect/portrait-beam-shake-preset.js";

const size = { width: 480, height: 640 };
describe("beam shake", () => {
	it("measures eye and nose protection in normalized lower-left coordinates", () => {
		const points = Array.from({ length: 106 }, () => ({ x: 240, y: 160 }));
		points[44].y = 192;
		points[52].x = 288;
		points[58].x = 144;
		const data = beamProtection({ ...size, sample: { points } });
		expect(data).toEqual([
			0.5,
			0.75,
			expect.closeTo(0.16),
			1,
			0.5,
			0.75,
			expect.closeTo(0.1243),
			1,
			0.5,
			0.75,
			expect.closeTo(0.2486),
			1,
		]);
	});
	it("disables face protection for missing and incomplete faces", () => {
		expect(beamProtection(size)).toEqual(
			beamProtection({ ...size, sample: { points: [{ x: 1, y: 2 }] } })
		);
		expect(beamProtection(size)[3]).toBe(0);
	});
	it("loops four source positions independently of the viewport and shutter radius", () => {
		const fixed = (x: number, y = 0) =>
			"{{{0,0,1,1},{0,68},{{" + x + "," + y + "},{" + x + "," + y + "}}}}";
		const names = [0, 1, 2, 3].map(
			(i) =>
				'["CC_Radial_Fast_Blur_0001_' +
				i +
				"_" +
				3 * i +
				'"]=' +
				fixed(180 * i, 640)
		);
		const script = Buffer.from(
			"local ae_attribute={" +
				[
					...names,
					'["ADBE_Gaussian_Blur_2_0001_0_0"]=' + fixed(55),
					'["ADBE_Glo2_0004_0_1"]=' + fixed(0.1),
					'["ADBE_Position_1_3"]=' + fixed(360, 640),
				].join(",") +
				"}"
		);
		const at = beamShakeClock({ ...size, script, values: [] });
		expect(
			[0, 0.75, 1.25, 1.8, 2.4].map((seconds) => at({ seconds }).position[0])
		).toEqual([0, 0.25, 0.5, 0.75, 0]);
		expect(at({ seconds: 0 })).toMatchObject({
			width: 360,
			height: 480,
			samples: 4,
			offset: 0,
			weight: expect.closeTo(0.833, 4),
		});
	});
	it("pins the animation and the complete comb and ray material", () => {
		const [preset] = PORTRAIT_BEAM_SHAKE;
		expect(preset.script.segments.at(-1)).toBe("AEData.lua");
		expect(preset.shaders).toHaveLength(14);
		expect(preset.images[0]).toMatchObject({ width: 1024, height: 1 });
	});
});
