import { describe, expect, it } from "vitest";
import { PORTRAIT_AFTERIMAGES } from "../qcut-independent-effect/portrait-afterimage-presets.js";
import { PORTRAIT_FINISHES } from "../qcut-independent-effect/portrait-finish-presets.js";
import { portraitMatteGraph } from "../qcut-independent-effect/portrait-matte-graph.js";
import { voltageGraph } from "../qcut-independent-effect/portrait-voltage.js";
import { shadowGraph } from "../qcut-independent-effect/portrait-shadow.js";
import { shadowAnchor } from "../qcut-independent-effect/portrait-shadow-motion.js";
import { silhouetteBounds } from "../qcut-independent-effect/portrait-bounds.js";
import {
	dashGraph,
	dashMotion,
} from "../qcut-independent-effect/portrait-dash.js";
import { liquidGraph } from "../qcut-independent-effect/portrait-liquid.js";
import {
	liquidMotion,
	liquidTracks,
} from "../qcut-independent-effect/portrait-liquid-motion.js";
import { oilGraph } from "../qcut-independent-effect/portrait-oil.js";

const profiles = [...PORTRAIT_AFTERIMAGES, ...PORTRAIT_FINISHES];
const size = { width: 481, height: 641 };
const frame = { seconds: 0, time: 0, duration: 4 };
function materials({ count }: { count: number }) {
	return Array.from({ length: count }, () =>
		Buffer.from("varying vec2 uv0; void main(){}")
	);
}
function mask() {
	const bytes = new Uint8Array(8 * 8);
	bytes[2 * 8 + 3] = 1;
	bytes[5 * 8 + 4] = 192;
	return { bytes, width: 8, height: 8, orientation: "top-left" as const };
}
function tracks({
	fields,
	table = "local AE",
	prefix = "",
}: {
	fields: Record<string, number[]>;
	table?: string;
	prefix?: string;
}) {
	const data = Object.entries(fields).map(([name, coordinates]) => {
		const value = "{" + coordinates.join(",") + "}";
		return (
			'["' + name + '"]={{{0,0,1,1},{0,90},{' + value + "," + value + "}}}"
		);
	});
	return Buffer.from(table + "={" + prefix + data.join(",") + "}");
}
function shadows({
	scale = 100,
	values = [],
}: {
	scale?: number;
	values?: number[];
} = {}) {
	const fields: Record<string, number[]> = {
		Position0: [619.5, 640],
		Scale0: [100],
		Light6: [2],
		Opacity6: [100],
		Light0: [1],
		RadialBlur1: [5],
	};
	for (const i of [2, 3, 4, 5, 7]) {
		fields["Position" + i] = [300, 400];
		fields["Scale" + i] = [scale];
		fields["Rotate" + i] = [0];
		fields["Opacity" + i] = [50];
	}
	return {
		...size,
		readMask: mask,
		values,
		script: tracks({ fields }),
		shaders: materials({ count: 10 }),
	};
}
const dash = {
	...size,
	shaders: materials({ count: 7 }),
	values: [0.3, 0.6, 1, 0.35],
	script: tracks({
		table: "local ae_attribute",
		prefix:
			'["ADBE_Position_0_0"]={{{0,0,1,1},{0,45},{{0,0},{0,0}}}},["ADBE_Position_2_1"]={{{0,0,1,1},{0,45},{{540,960},{1620,960}}}},',
		fields: {
			ADBE_Position_0_0: [1080, 480],
			ADBE_Offset_0001_0_0: [1080, 0],
			ADBE_Position_3_2: [0, 1920],
			"ADBE_IE_5a1ff1b7caffac514aaba44-0001_2_1": [2],
			"ADBE_IE_5a1ff1b7caffac514aaba44-0002_2_2": [0.125],
			ADBE_Motion_Blur_0002_0_0: [21],
			ADBE_Motion_Blur_0002_0_1: [11],
		},
	}),
};
const liquid = {
	...size,
	shaders: materials({ count: 11 }),
	readMask: mask,
	values: [],
	frameRate: 24,
	controller: tracks({
		table: "data.ae_attribute",
		fields: {
			CC_Mr_Mercury_RadiusX: [49],
			CC_Mr_Mercury_LightHeight: [50],
			CC_Mr_Mercury_LightPosition: [540, 960],
			BCC_Mr_Mercury_Scale: [50],
			WCC_Mr_Mercury_Scale_1: [200],
			WCC_Mr_Mercury_Scale_2: [100],
			Matting_Opacity: [50],
			Matting_Scale: [200],
			Matting_Gaussian_Blur_Amount: [33],
			Glow_Threshold: [50],
			Glow_Intensity: [0.5],
			Position: [540, 1920],
			Rotate_Z: [12],
			Scale: [150],
		},
	}),
};
describe("portrait matte materials", () => {
	it("pins every active shader and keeps animation sequences separate from static images", () => {
		expect(profiles.map((p) => [p.name, p.shaders.length])).toEqual([
			["影分身", 10],
			["瞬移", 7],
			["电光灼烧", 10],
			["空气流体", 11],
			["油画模糊", 11],
		]);
		for (const profile of profiles) {
			expect(profile.requiresMatte).toBe(true);
			expect(profile.packageHash).toMatch(/^[0-9a-f]{32}$/);
			for (const asset of [profile.script, ...profile.shaders]) {
				expect(asset.size).toBeGreaterThan(0);
				expect(asset.sha256).toMatch(/^[0-9a-f]{64}$/);
			}
		}
		const oil = profiles.find((p) => p.kind === "portrait-oil");
		const electric = profiles.find((p) => p.kind === "portrait-voltage");
		expect(
			electric?.images.map(({ width, height }) => [width, height])
		).toEqual([
			[512, 512],
			[300, 50],
		]);
		expect(oil?.images[0]).toMatchObject({ width: 512, height: 512 });
		expect(oil?.streams[0]).toMatchObject({
			fps: 16,
			strips: [{ width: 500, height: 281, startIndex: 1, frames: 10 }],
		});
	});
	it("routes all matte profiles while leaving unrelated effects alone", () => {
		const options = {
			...shadows(),
			frameRate: 24,
			controller: liquid.controller,
		};
		const layouts = {
			"portrait-dash": { ...options, ...dash },
			"portrait-liquid": { ...options, ...liquid },
			"portrait-shadow": options,
			"portrait-oil": { ...options, shaders: materials({ count: 11 }) },
			"portrait-voltage": { ...options, shaders: voltageShaders() },
		};
		for (const { kind } of profiles) {
			const graph = portraitMatteGraph({ ...layouts[kind], kind });
			expect(graph?.passes.length).toBeGreaterThan(0);
		}
		expect(
			portraitMatteGraph({ ...options, kind: "instant-blur" })
		).toBeUndefined();
	});
	it("fails closed on missing materials and nonliteral controller input", () => {
		expect(() => voltageGraph({ ...size, values: [], shaders: [] })).toThrow(
			/material/
		);
		expect(() => shadowGraph({ ...shadows(), shaders: [] })).toThrow(
			/material/
		);
		expect(() => dashGraph({ ...dash, shaders: [] })).toThrow(/material/);
		expect(() => liquidGraph({ ...liquid, controller: undefined })).toThrow(
			/animation/
		);
		expect(() => liquidGraph({ ...liquid, shaders: [] })).toThrow(/material/);
		expect(() => oilGraph({ ...size, values: [], shaders: [] })).toThrow(
			/material/
		);
		expect(() =>
			liquidTracks({
				controller: Buffer.from("data.ae_attribute = { x=run() }"),
			})
		).toThrow();
	});
});
describe("shadow copies", () => {
	it("anchors inside the raw silhouette without changing padded bounds for older profiles", () => {
		const input = mask();
		expect(silhouetteBounds(input)).toEqual({
			x: 0.25,
			y: 0.875,
			width: 0.5,
			height: -0.75,
		});
		expect(shadowAnchor({ mask: input })).toEqual({
			anchorX: 0.5,
			anchorY: 0.625,
		});
		input.bytes.fill(0);
		expect(shadowAnchor({ mask: input })).toEqual({
			anchorX: 0.5,
			anchorY: 0.5,
		});
		expect(() =>
			shadowAnchor({ mask: { ...input, orientation: "bottom-left" } })
		).toThrow();
	});
	it("uses the pre-quantization contour even when the outer alpha rounds away", () => {
		const input = {
			width: 128,
			height: 224,
			orientation: "top-left" as const,
			bytes: new Uint8Array(128 * 224),
		};
		input.bytes[112 * 128 + 50] = 1;
		input.bytes[181 * 128 + 87] = 1;
		const mask = {
			...input,
			subjectBounds: { left: 51, top: 113, right: 88, bottom: 182 },
		};
		const { anchorX, anchorY } = shadowAnchor({ mask });
		expect(anchorX).toBe(0.54296875);
		expect(anchorY).toBeCloseTo(0.42075893, 6);
		expect(silhouetteBounds({ ...mask, margin: 0 })).toEqual(
			silhouetteBounds(mask)
		);
		expect(shadowAnchor({ mask: { ...input, subjectBounds: null } })).toEqual({
			anchorX: 0.5,
			anchorY: 0.5,
		});
	});
	it("clips the coverage kernel on all four borders", () => {
		const input = mask();
		expect(
			silhouetteBounds({
				...input,
				subjectBounds: { left: 0, top: 0, right: 8, bottom: 8 },
			})
		).toEqual({ x: 0, y: 1, width: 1, height: -1 });
	});
	it("shares the radial center while keeping the foreground independent of copy strength", () => {
		const graph = shadowGraph(shadows({ values: [0.5, 0.25, 0.4] }));
		const data = graph.timing(frame);
		expect(graph.passes).toHaveLength(19);
		expect(graph.passes[5].uniforms.u_Radius).toBeCloseTo(9.548);
		expect(graph.passes[6].uniforms.u_Radius).toBe(12.4);
		expect(graph.passes[8]).toMatchObject({
			height: 320,
			width: 240,
			inputs: { u_sprite: 1 },
			vectorTracks: [{ count: 99, width: 3 }],
		});
		expect(data.readFloatLE(3 * 32 + 4)).toBe(0.625);
		expect(data.readFloatLE(7 * 32 + 4)).toBe(0.5);
		expect(data.readFloatLE(13 * 32)).toBeCloseTo(0.2);
		expect(data.readFloatLE(13 * 32 + 16)).toBe(1);
		expect(data.readFloatLE(18 * 32 + 4)).toBe(0.25);
		expect(data.length).toBe(graph.clockSlots * 32 + 5 * 33 * 9 * 4);
	});
	it("clips collapsed copies and keeps all inverse transforms finite", () => {
		const graph = shadowGraph(shadows({ scale: 0 }));
		const data = graph.timing(frame);
		const start = graph.clockSlots * 32;
		expect(data.readFloatLE(start + 24)).toBe(-1);
		for (let i = start; i < data.length; i += 4)
			expect(Number.isFinite(data.readFloatLE(i))).toBe(true);
	});
});
describe("dash", () => {
	it("uses the final shake binding, delays the ghost and resets its loop independently of speed", () => {
		const at = dashMotion(dash);
		const start = at(frame);
		expect(start.shake).toEqual([0.25, 0.125, 0.25, 0.125, 0.178]);
		expect(start.exposure).toEqual([1, 0.125]);
		expect(start.widths).toEqual([10, 5]);
		expect(start.offsets).toEqual([0.5, 0.5, -0.5, -0.5]);
		expect(start.trail[4]).toBe(2.26);
		const early = at({ ...frame, seconds: 0.2 }).trail;
		expect(early[2]).toBeLessThan(early[0]);
		const late = at({ ...frame, seconds: 0.55 }).trail;
		expect(late[2]).toBeGreaterThan(late[0]);
		expect(at({ ...frame, seconds: 2.100001 })).toEqual(
			at({ ...frame, seconds: 0.000001 })
		);
		expect(() => at({ ...frame, seconds: -1 })).toThrow();
	});
	it("preserves source alpha and keeps the two motion blur inputs separate", () => {
		const graph = dashGraph(dash);
		expect(graph.passes).toHaveLength(9);
		expect(graph.passes[4]).toMatchObject({ width: 240, height: 320 });
		expect(graph.passes[5].inputs).toEqual({
			bgmask: -1,
			u_albedo: 0,
			shake: 5,
			motion_blur_ghost: 4,
			motion_blur: 2,
		});
		expect(graph.passes[8].inputs).toEqual({ inputTex: 8, u_albedo: 0 });
		expect(graph.timing(frame)).toEqual(graph.timing({ ...frame }));
	});
});
describe("liquid reflections", () => {
	it("applies the previous camera update after the first frame and clamps the authored period", () => {
		const motion = liquidMotion(liquid);
		const initial = motion(frame);
		expect(initial.blur).toBe(21);
		expect(initial.transform[2]).toBeCloseTo(-0.747706);
		const later = motion({ ...frame, seconds: 1 });
		expect(later.noise[0]).toBeCloseTo(2.9 / 3);
		expect(later.transform).toEqual([0, -0.5, 12, 1.5]);
		expect(later.blur).toBe(16);
		expect(later.blend).toEqual([0.5, 0.5, 2, 0.5, 0.5, 0.5]);
		expect(motion({ ...frame, duration: 1, seconds: 1 }).noise[0]).toBeCloseTo(
			2.9 / 2.8
		);
		expect(motion(frame)).toEqual(initial);
	});
	it("reads a shared scale curve on a legacy twelve-value track", () => {
		const read = liquidTracks({
			controller: Buffer.from(
				"data.ae_attribute = {Scale={{{0,0,1,1,0,0,0,0,0,0,0,0},{0,10},{{0},{100}}}}}"
			),
		});
		expect(read({ name: "Scale" })({ time: 5 })).toBeCloseTo(50, 2);
	});
	it("distinguishes absent controls from zero, including the two specular lights", () => {
		const original = liquidGraph(liquid);
		const zero = liquidGraph({ ...liquid, values: [0, 0, 0, 0, 0] });
		expect(original.passes[2].uniforms.u_LightIntensity).toBe(1.79);
		expect(original.passes[7].uniforms.u_LightIntensity).toBe(2.5);
		expect(zero.passes[2].uniforms.u_LightIntensity).toBe(0);
		expect(zero.passes[8].uniforms).toMatchObject({
			u_LiquidIntensity: 0,
			u_MattingZoom1: 1 / 0.85,
		});
		expect(original.passes[4]).toMatchObject({ width: 120, height: 160 });
		expect(original.passes[11].uniforms.horzR).toBe(55.15);
		expect(original.passes[13].uniforms.ColorB).toEqual([1, 1, 1]);
	});
});
describe("oil painting", () => {
	it("reads a separate grain sequence and LUT while preserving distinct midtone and highlight chains", () => {
		const graph = oilGraph({
			...size,
			values: [0.2, 0.3, 0.4, 0.5, 0.6],
			shaders: materials({ count: 11 }),
		});
		expect(graph.passes[0].inputs.mattingImg).toBe(-1);
		expect(graph.passes[1].uniforms.blurSize).toBe(0.8);
		expect(graph.passes[2]).toMatchObject({
			width: 240,
			height: 320,
			uniforms: { grayLow: 0.75, grayHigh: 0.8 },
		});
		expect(graph.passes[5]).toMatchObject({
			inputs: { _MainTex: -3, oriImgTex: 2 },
			uniforms: { lightIns: 0.3, texIns: 0.6 },
		});
		expect(graph.passes[6].inputs.inputImageTexture).toBe(0);
		expect(graph.passes[10]).toMatchObject({
			inputs: { filterTexture: -2, oriImgTex: 6 },
			uniforms: { filterIns: 0.5, lightIns: 0.2 },
		});
	});
});
function voltageShaders() {
	const shaders = materials({ count: 10 });
	shaders[4] = Buffer.from(
		"#version 300 es\nin vec2 uv; out vec4 glFragColor; uniform float time; void main(){glFragColor=vec4(uv,time,1.);}"
	);
	shaders[8] = Buffer.from(
		"varying vec2 uv; uniform sampler2D inputImageTexture; void main(){gl_FragColor=texture2D(inputImageTexture,uv);}"
	);
	shaders[9] = Buffer.from(
		"#version 300 es\nin vec2 uv;out vec4 fragColor;uniform sampler2D texScanLineGlow;void main(){fragColor=texture(texScanLineGlow, uv);}"
	);
	return shaders;
}
describe("lightning sweep", () => {
	it("drives direction, speed and mask softness from separate controls", () => {
		const graph = voltageGraph({
			...size,
			values: [0.25, 0.4, 0.75, 0.3, 1, 0.9],
			shaders: voltageShaders(),
		});
		expect(graph.passes).toHaveLength(20);
		expect(graph.passes[0].source).toContain("#define uv0 (2.*vUv-1.)");
		expect(graph.passes[1]).toMatchObject({
			width: 96,
			height: 128,
			inputs: { inputTexture: -1 },
		});
		expect(graph.passes[3].uniforms.sigma).toBeCloseTo(0.2);
		expect(graph.passes[5].uniforms.cosVal).toBeCloseTo(0);
		expect(graph.passes[5].uniforms.sinVal).toBeCloseTo(1);
		expect(graph.passes[5].uniforms.period).toBeCloseTo(0.5);
		expect(graph.passes[5].source).not.toContain("#version 300");
		expect(graph.passes[5].source).toContain("#define time (qClock.x)");
		expect(graph.timing({ ...frame, seconds: 0.375 }).readFloatLE(5 * 32)).toBe(
			0.375
		);
		expect(graph.passes[6].uniforms.thickness).toBe(0.9);
		expect(graph.passes[7].uniforms.complexity).toBeCloseTo(0.039);
		expect(graph.passes[19].uniforms).toEqual({
			colorOffset: 0.4,
			glowInt: 0.75,
		});
	});
	it("keeps all four glow channels in two texture planes through each blur", () => {
		const graph = voltageGraph({
			...size,
			values: [],
			shaders: voltageShaders(),
		});
		expect(graph.passes[5].uniforms.period).toBe(3);
		for (const [index, direction] of [0, 1, 0, 1].entries()) {
			const at = 11 + index * 2;
			const [base, tail] = graph.passes.slice(at, at + 2);
			expect(base.uniforms.blurV).toBe(direction);
			expect(base.inputs).toEqual({ inputImageTexture: at - 1, qTail: at });
			expect(tail.inputs).toEqual(base.inputs);
			expect(base.source).toContain("texture(qTail,uv)/255.");
			expect(base.source).toContain("floor(codes)/255.");
			expect(tail.source).toContain("fract(codes)");
		}
		expect(graph.passes[19].inputs).toEqual({
			texSrc: 0,
			texScanLineFlag: 8,
			texScanLineGlow: 18,
			qTail: 19,
			texColorMap: -3,
			texFilter: -2,
			texGlowNoise: 1,
		});
		expect(graph.passes[19].source).toContain("texture(qTail,uv)/255.");
	});
});
