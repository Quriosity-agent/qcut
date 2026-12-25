// @vitest-environment node
import { remap } from "../qcut-independent-effect/plate.js";
import { describe, expect, it } from "vitest";
import {
	heartPlateClock,
	heartSweepPlan,
} from "../qcut-independent-effect/layer-heart-sweep.js";
import { LAYER_HEART_SWEEP_PRESETS } from "../qcut-independent-effect/layer-heart-sweep-presets.js";

function fixture({
	values = [],
	iris = 6,
	width = 320,
	height = 180,
}: {
	values?: number[];
	iris?: number;
	width?: number;
	height?: number;
} = {}) {
	const tracks = {
		"AE_Transform_80-trs#p0_position#vector": "550,942,0",
		"S_Glow_84-effect0#brightness#number": "4",
		"HeartBlur#Iris Scale#number": String(iris),
		"Exposure_Root_88-effect0#exposure#number": "-2",
		"LumiAnimSeqLoader_168-effect0#videoTime#number": "1",
	};
	const rows = Object.entries(tracks).map(
		([key, value]) =>
			"['" + key + "']={{{0,0,1,1},{0,4},{{" + value + "},{" + value + "}}}},"
	);
	const material = Buffer.from(
		"varying vec2 uv0; void main(){gl_FragData[0]=vec4(uv0,0.,1.);}"
	);
	return {
		width,
		height,
		frameRate: 24,
		values,
		data: {
			fragment: material,
			stages: Array<typeof material>(15).fill(material),
			animation: Buffer.from("local ae_keyframes={" + rows.join("\n") + "}"),
			kernel: undefined,
			kernelVertex: undefined,
			textures: [],
		},
	};
}
const frame = { seconds: 1, duration: 2, time: 1 };
describe("heart sweep", () => {
	it("pins the color tables, vignette, footage and animation", () => {
		const [preset] = LAYER_HEART_SWEEP_PRESETS;
		expect(preset.textures.map(({ width, height }) => [width, height])).toEqual(
			[
				[512, 512],
				[540, 960],
				[512, 512],
			]
		);
		expect(preset.clips[0]).toMatchObject({
			width: 540,
			height: 960,
			frames: 119,
			fps: 30,
		});
		expect(preset.animation.file).toMatch(/LumiExportData\.lua$/);
		const packet = fixture();
		packet.data.stages.pop();
		expect(() => heartSweepPlan(packet)).toThrow(/Incomplete/);
	});
	it("keeps the Sobel target and uses separate widths for color and coverage", () => {
		const {
			graph: { passes },
		} = heartSweepPlan(fixture());
		expect(passes[3]).toMatchObject({ width: 180, height: 101 });
		expect(passes[3].uniforms.u_ScreenParams).toEqual([
			180,
			101,
			1 + 1 / 180,
			1 + 1 / 101,
		]);
		expect(passes[4].uniforms.ColorRadius).toEqual(
			[39.096, 39.096, 39.096, 21.6].map(Math.fround)
		);
		expect(passes[5].uniforms.ColorRadius).toEqual(
			[3.672, 3.672, 3.672, 21.6].map(Math.fround)
		);
		expect(passes[6].uniforms.ColorRadius).toEqual(
			passes[4].uniforms.ColorRadius
		);
		expect(passes[7].uniforms.ColorRadius).toEqual(
			passes[5].uniforms.ColorRadius
		);
	});
	it("reduces only the fully open heart pass before its final resample", () => {
		const { graph } = heartSweepPlan(fixture());
		const data = graph.timing(frame);
		expect(graph.passes[17].clockSize).toBeFalsy();
		expect(graph.passes[18].clockSize).toBe(true);
		expect(data.readFloatLE(18 * 32 + 24)).toBe(224);
		expect(data.readFloatLE(18 * 32 + 28)).toBe(125);
		const edge = heartSweepPlan(fixture({ iris: 4.5 })).graph.timing(frame);
		expect(edge.readFloatLE(18 * 32 + 24)).toBe(320);
		expect(edge.readFloatLE(18 * 32 + 28)).toBe(180);
	});
	it("preserves zero controls while keeping the video seek independent of opacity", () => {
		const { video, graph, timing } = heartSweepPlan(
			fixture({ values: Array(8).fill(0) })
		);
		const data = graph.timing(frame);
		expect(timing).toEqual({ duration: 3.9, speed: 0 });
		expect(video(frame)).toEqual([29]);
		for (const index of [0, 1, 8, 10, 12, 14, 16, 17, 18, 21])
			expect(Math.abs(data.readFloatLE(index * 32))).toBe(0);
	});
	it("fades adjusted values once the three-second minimum composition ends", () => {
		const { graph } = heartSweepPlan(fixture({ values: Array(8).fill(1) }));
		const read = ({
			seconds,
			duration,
		}: {
			seconds: number;
			duration: number;
		}) => graph.timing({ ...frame, seconds, duration }).readFloatLE(32);
		expect(read({ seconds: 1.9, duration: 2 })).toBe(1);
		expect(read({ seconds: 3.75, duration: 4 })).toBeCloseTo(0.5, 5);
		expect(read({ seconds: 3.95, duration: 4 })).toBe(0);
	});
});

it("reconstructs decoder priming at fractional 3.9-second loop boundaries on a seek", () => {
	const track = ({ time }: { time: number }) =>
		60 * remap({ progress: time / 60 });
	const seek = heartPlateClock({ frameRate: 24, track });
	const { localTime } = heartSweepPlan(fixture());
	const indexAt = ({ j }: { j: number }) => {
		const seconds = Math.round((j / 24) * 1e6) / 1e6;
		return seek({
			seconds,
			duration: 120,
			time: localTime({ elapsed: seconds }),
		});
	};
	for (const j of [360, 128, 224, 20, 378, 360]) {
		const requested = Math.floor(
			track({
				time: localTime({ elapsed: Math.round((j / 24) * 1e6) / 1e6 }),
			}) * 30
		);
		expect(indexAt({ j })).toBe(requested - Number(j === 20 || j === 224));
	}
});

it("keeps frame zero on exact 30 fps lap starts, including after a backward seek", () => {
	const { localTime } = heartSweepPlan({ ...fixture(), frameRate: 30 });
	const track = ({ time }: { time: number }) => 2 * time;
	const seek = heartPlateClock({ frameRate: 30, track });
	const offBoundary = Math.round((296 / 24) * 1e6) / 1e6;
	expect(localTime({ elapsed: offBoundary })).toBe(offBoundary % 3.9);
	for (const j of [702, 351, 117, 468, 234, 585, 351]) {
		const elapsed = j / 30;
		expect(localTime({ elapsed })).toBe(0);
		expect(localTime({ elapsed: elapsed - 0.000001 })).toBeCloseTo(3.899999, 6);
		const seconds = (j + 9) / 30;
		const time = localTime({ elapsed: seconds });
		expect(time).toBeCloseTo(0.3, 6);
		expect(seek({ seconds, duration: 40, time })).toBe(
			Math.floor(track({ time }) * 30)
		);
	}
});
