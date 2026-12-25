// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import {
	flightGraph,
	isFlight,
} from "../qcut-independent-effect/layer-flight.js";
import { curtainSession } from "../qcut-independent-effect/layer-flight-curtain.js";
import { LAYER_FLIGHT_CURTAIN_PRESETS } from "../qcut-independent-effect/layer-flight-curtain-presets.js";

function setup({ values = [] }: { values?: number[] }) {
	const rows = [
		["AE_Transform_22-trs#scale#vector", 100],
		["AdjustGlow_78-effect0#glowIntensity#number", 2],
		["lumi_turbulent_spectrum_80-effect0#evolution#number", 120],
		["LumiDirectionBlur_83-effect0#steps#number", 8],
		...[94, 53, 19, 145].map((id) => [
			"AE_Transform_" + id + "-trs#opacity#number",
			80,
		]),
	].map(
		([name, value]) =>
			"['" +
			name +
			"']={{{0,0,1,1},{0,3},{{" +
			value +
			"},{" +
			value +
			"}},{6417},{2}}}"
	);
	return flightGraph({
		kind: "glow-curtain",
		width: 853,
		height: 481,
		values,
		animation: Buffer.from("local ae_keyframes={" + rows.join(",") + "}"),
		stages: Array.from({ length: 13 }, () => Buffer.from("void main(){}")),
	});
}
describe("Opening glow", () => {
	it("shares the highlight blur and displaces the two color layers with independent masks", () => {
		const [profile] = LAYER_FLIGHT_CURTAIN_PRESETS;
		expect(isFlight(profile.kind)).toBe(true);
		expect(profile.textures.map((t) => t.name)).toEqual(["noise.png"]);
		expect(profile.stages).toHaveLength(12);
		const { graph, timing } = setup({});
		expect(timing).toMatchObject({ activeUntil: 1.05, initialSpeed: 1 });
		const glows = graph.passes.filter(
			(p) => p.inputs.u_blurTexture !== undefined
		);
		expect(glows.map((p) => p.inputs.u_blurTexture)).toEqual([4, 4]);
		expect(glows.every((p) => p.sourceAlpha)).toBe(true);
		expect(graph.passes[3]).toMatchObject({ width: 639, height: 360 });
		const warps = graph.passes.filter(
			(p) => p.inputs.u_verticalImage !== undefined
		);
		expect(warps.map((p) => p.inputs.u_verticalImage)).toEqual([5, -1]);
		const data = graph.timing({ seconds: 0, time: 0, duration: 5 });
		expect(glows.map((p) => data.readFloatLE(p.clockSlot * 32))).toEqual([
			2, 1,
		]);
	});
	it("honors minimum and maximum sliders without reactivating the opening on longer clips", () => {
		const minimum = setup({ values: [0, 0, 0, 0, 0] });
		const maximum = setup({ values: [1, 1, 1, 1, 1] });
		expect(minimum.timing).toMatchObject({
			initialSpeed: 0.425,
			activeUntil: 1.05,
			duration: Number.MAX_VALUE,
		});
		expect(maximum.timing).toMatchObject({
			initialSpeed: 2.925,
			activeUntil: 1.05,
		});
		expect(minimum.graph.passes[1].uniforms.u_threshold).toBeCloseTo(1.2);
		expect(maximum.graph.passes[1].uniforms.u_threshold).toBeCloseTo(0.3);
		for (const { graph } of [minimum, maximum]) {
			expect(graph.passes.length).toBeLessThan(48);
			expect(
				graph.timing({ time: 0.5, seconds: 0.5, duration: 60 }).length
			).toBe(graph.clockSlots * 32);
		}
	});
	it("keeps premultiplied source-over after the last visible frame and handles a seek back", async () => {
		const input = new Uint8Array([26, 34, 37, 59, 16, 26, 34, 255]);
		const close = vi.fn(async () => {});
		const session = curtainSession({ renderer: { draw: () => input, close } });
		const draw = (seconds: number) =>
			session.draw({ seconds, duration: 40, input });
		expect(await draw(1.05)).toBe(input);
		expect(Array.from(await draw(1.050001))).toEqual([
			46, 60, 65, 104, 16, 26, 34, 255,
		]);
		expect(await draw(0.25)).toBe(input);
		expect(input[3]).toBe(59);
		await session.close();
		expect(close).toHaveBeenCalledOnce();
	});
});
