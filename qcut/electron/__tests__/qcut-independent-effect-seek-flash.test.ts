// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readSeekTracks } from "../qcut-independent-effect/seek-keyframes.js";
import {
	strobeClock,
	lumaTexture,
} from "../qcut-independent-effect/seek-strobe.js";
import { flareClock } from "../qcut-independent-effect/seek-flash.js";
import { SEEK_PRESETS } from "../qcut-independent-effect/seek-presets.js";

function track({
	n,
	base = 0,
	scale = 1,
}: {
	n: number;
	base?: number;
	scale?: number;
}) {
	const keys = Array.from(
		{ length: n },
		(_, j) =>
			"{{0,0,1,1,},{" +
			j +
			"," +
			(j + 1) +
			",},{{" +
			(base + scale * j) +
			"},{" +
			(base + scale * (j + 1)) +
			"},},},"
	);
	return ['["ADBE_test"]={', ...keys, "},"].join("\n");
}

describe("pinned animation data", () => {
	it("pins all animation tables alongside their shaders", () => {
		const animated = SEEK_PRESETS.filter((p) => p.animation);
		const bySource = {
			"AmazingFeature/effects/Glow/lua/SeekModeScript.lua": ["flash-tremor"],
			"AmazingFeature/lua/AEData.lua": [
				"corner-zoom",
				"light-trails",
				"snapshot-stack",
			],
			"AmazingFeature/lua/LumiFamily/LumiExportData.lua": [
				"amber-leak",
				"anime-halo",
				"autumn-matte",
				"banana-rain",
				"bar-curtain",
				"butterfly-window",
				"bent-glitch",
				"birthday-banner",
				"blink-focus",
				"broken-signal",
				"camera-stencil",
				"cascade-cards",
				"chromatic-dream",
				"color-afterimages",
				"color-lights",
				"color-quad",
				"color-shake",
				"defocus-drift",
				"double-loupe",
				"double-rays",
				"dream-opening",
				"dust-assemble",
				"early-reel",
				"envelope-rise",
				"fault-entrance",
				"film-flare",
				"film-matte",
				"film-mount",
				"finder-push",
				"firefly-glow",
				"flare-pulse",
				"flash-flight",
				"flash-halo",
				"floating-frame",
				"fluorescent-sky",
				"focus-dispersion",
				"focus-finder",
				"football-confetti",
				"forest-glow",
				"fortune-border",
				"fullscreen-switch",
				"glass-reflection",
				"glass-window",
				"glitch-color-three",
				"glitch-countdown",
				"glow-curtain",
				"glitch-hold",
				"glitch-static",
				"glow-rebound",
				"hand-lens",
				"haze-wipe",
				"heart-curtain",
				"heart-sweep",
				"hover-panel",
				"ink-wash",
				"instant-exposure",
				"kinetic-spin",
				"light-scan",
				"lion-border",
				"lumi-countdown",
				"lumi-horse",
				"lumi-negative",
				"lumi-torch",
				"meadow-prelude",
				"melancholy-snow",
				"metro-doors",
				"multiple-fault",
				"opening-cards",
				"opening-stars",
				"orbit-glow",
				"overlap-photos",
				"paint-sweep",
				"paper-drift",
				"pearl-frame",
				"peel-film",
				"glass-countdown",
				"newspaper-tear",
				"piano-flow",
				"pin-unlock",
				"prism-bounce",
				"prism-countdown",
				"prism-impact",
				"punch-pull",
				"punch-zoom",
				"rainbow-halo",
				"rainbow-strobe",
				"ramped-wipe",
				"record-vortex",
				"rising-beams",
				"rotating-strip",
				"shake-lens",
				"silk-fireworks",
				"silver-rain",
				"six-led",
				"slide-strip",
				"sliding-piece",
				"smooth-flight",
				"spin-tremor",
				"spinning-orb",
				"spring-bubbles",
				"spring-halo",
				"square-bokeh",
				"scene-collapse",
				"stacked-photos",
				"stacked-shutter",
				"stacked-windows",
				"static-fault",
				"steam-wipe",
				"stitched-tunnel",
				"stripe-flash",
				"summer-night",
				"summer-palms",
				"sunlit-door",
				"triptych",
				"turbulent-hit",
				"turn-shiver",
				"twist-zoom",
				"tyndall-spin",
				"vertical-bokeh",
				"vhs-memory",
				"vinyl-memory",
				"zoom-entrance",
			],
			"AmazingFeature/lua/LumiFamily/LumiManager.lua": [
				"shake-glow",
				"ripple-strobe",
			],
			"AmazingFeature/lua/SeekModeScript.lua": [
				"blue-flash-glow",
				"circle-split",
				"color-flicker",
				"cross-shake",
				"cutaway-flash",
				"dynamic-trails",
				"flare",
				"flash-jump",
				"flash-lamp",
				"flip-zoom",
				"freeze-flash",
				"hdr-radiance",
				"heartbeat-two",
				"idea-focus",
				"lens-repeat",
				"live-intro",
				"local-camera-push",
				"memory-zoom",
				"mosaic-zoom",
				"moving-window",
				"pixel-shock",
				"prism-shake",
				"rain-drop-ii",
				"rebound-shake",
				"rewind-grab",
				"ripple-smear",
				"rotation-rebound",
				"shake-camera",
				"starlight-zoom",
				"soft-lens-glow",
				"spectrum-player",
				"spirit-echo",
				"strobe",
				"vertical-flash",
				"water-ripple",
				"water-swirl",
			],
			"AmazingFeature/lua/seqConfig.lua": ["burst-contact"],
			"AmazingFeature/lua/src/AE.lua": [
				"camera-repeat-shake",
				"camera-swing-shutter",
				"camera-vertical-flash",
				"center-flash",
				"flip-curtain",
				"focus-dv",
				"kinetic-lens-zoom",
				"round-monitor",
				"split-crop",
				"swing-retime",
			],
			"AmazingFeature/lua/src/Profiles.lua": ["film-five"],
			"amazingfeature/lua/SeekModeScript.lua": ["mermaid"],
			"yuyan/prefabs/fish_eye_yuyan/lua/SeekModeScript.lua": ["fish-eye-iv"],
		};
		expect(animated).toHaveLength(Object.values(bySource).flat().length);
		for (const [file, kinds] of Object.entries(bySource)) {
			const profiles = animated.filter(
				({ animation }) => animation?.file === file
			);
			expect(profiles.map(({ kind }) => kind).sort()).toEqual(
				[...kinds].sort()
			);
		}
		for (const { animation } of animated) {
			expect(animation?.sha256).toMatch(/^[0-9a-f]{64}$/);
			expect(animation?.size).toBeGreaterThan(0);
		}
	});
	it("evaluates scalars and the Y component of position tracks, including holds", () => {
		const vector =
			'["ADBE_position"]={\n{{0,0,1,1,},{0,1,},{{1,3,4},{1,7,4},},},\n},';
		const clock = readSeekTracks({
			text: track({ n: 2 }) + "\n" + vector,
			counts: [2, 1],
		});
		expect(clock({ progress: 0.25 })[0]).toBeCloseTo(0.5, 3);
		expect(clock({ progress: 0.25 })[1]).toBeCloseTo(5, 3);
		expect(clock({ progress: 1 })).toEqual([2, 7]);
		expect(clock({ progress: -1 })).toEqual([0, 3]);
	});
	it("keeps both axes of a position track split across lines", () => {
		const text =
			'["ADBE_position"]={\n{{0,0,1,1,},{0,10,},{{1,3,4},\n  {9,7,4},},},\n},';
		const x = readSeekTracks({ text, counts: [1], vectorAxis: 0 });
		const y = readSeekTracks({ text, counts: [1] });
		expect(x({ progress: 0.25 })[0]).toBeCloseTo(3, 3);
		expect(y({ progress: 0.25 })[0]).toBeCloseTo(4, 3);
		expect(x({ progress: 1 })[0]).toBe(9);
		expect(() =>
			readSeekTracks({ text: text.slice(0, -3) + "\n{{0,0,", counts: [1] })
		).toThrow(/animation/);
	});
	it("rejects malformed keyframes and never evaluates expressions", () => {
		for (const text of [
			"throw new Error()",
			track({ n: 1 }),
			track({ n: 2 }).replace("{0,1,}", "{1,1,}"),
			track({ n: 2 }).replace("0,0,1,1,", "0,1,"),
		])
			expect(() => readSeekTracks({ text, counts: [2] })).toThrow(/animation/);
		expect(() => lumaTexture({ text: "local ypts={{1,0},}" })).toThrow(
			/tone curve/
		);
	});
	it("encodes a monotonic luma mapping into a 1024-entry packed curve", () => {
		const knots = Array.from({ length: 16 }, (_, i) => i / 15).flatMap((k) => [
			k,
			k,
		]);
		const result = lumaTexture({
			text: "local ypts={{" + knots.join(",") + "},}",
		});
		expect(result.length).toBe(4096);
		for (const j of [0, 100, 512, 1023]) {
			const v =
				result[j * 4] + result[j * 4 + 1] / 255 + result[j * 4 + 2] / 65025;
			expect(v).toBeCloseTo((j + 0.5) / 1024, 3);
		}
	});
});
describe("frame-independent replay of animated flashes", () => {
	const text = [track({ n: 35 }), track({ n: 35 })].join("\n");
	it("updates luma now and exposure one frame later across a seek and wrap", () => {
		const clock = strobeClock({ text, frameRate: 10, values: [] });
		const frame = clock({ seconds: 0.5 });
		expect(frame.progress).toBeCloseTo(14, 3);
		expect(frame.intensity).toBeCloseTo(0.175, 3);
		const wrap = clock({ seconds: 1 });
		expect(wrap.progress).toBeCloseTo(31.5, 3);
		expect(wrap.intensity).toBeCloseTo(0, 4);
		expect(clock({ seconds: 0.5 })).toEqual(frame);
	});
	it("handles zero controls and rejects invalid frame rates", () => {
		expect(
			strobeClock({ text, frameRate: 24, values: [0, 0] })({ seconds: 3 })
				.progress
		).toBe(0);
		expect(() => strobeClock({ text, frameRate: 0, values: [] })).toThrow(
			/frame rate/
		);
	});
	it("uses authored scene defaults and the native three second minimum before fading", () => {
		const data = [
			track({ n: 24, base: 1, scale: 0 }),
			track({ n: 174, base: 10, scale: 0 }),
			track({ n: 181, base: 1, scale: 0 }),
			track({ n: 155, base: 648, scale: 0 }),
		].join("\n");
		const clock = flareClock({ text: data, values: [] });
		const mid = clock({ seconds: 1.8, duration: 2 });
		expect(mid.shift).toBeCloseTo(0.0558);
		expect(mid.exposure).toBeCloseTo(1.2);
		expect(mid.radius).toBeCloseTo(13);
		expect(clock({ seconds: 3.75, duration: 4 }).radius).toBeCloseTo(6.5);
		expect(clock({ seconds: 4, duration: 4 }).radius).toBeCloseTo(0);
	});
});
