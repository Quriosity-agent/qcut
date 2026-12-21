// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, vi } from "vitest";
import { JIANYING_TRANSITIONS } from "../jianying-transition/jianying-transition-catalog";
import { renderJianyingTimelineTransitions } from "../jianying-transition/render";
import { inspectJianyingTransitionRuntime } from "../jianying-transition/runtime-discovery";
import {
	INDEPENDENT_TRANSITIONS,
	resolveIndependentPreset,
	resolveIndependentTimelinePreset,
	syncRendererMediaPresets,
} from "../native-pipeline/transitions/independent-presets";

vi.mock("electron", () => ({
	app: { getPath: () => tmpdir(), isPackaged: false },
}));
vi.mock("../jianying-transition/runtime-discovery", () => ({
	inspectJianyingTransitionRuntime: vi.fn(() => {
		throw new Error("Private runtime disabled");
	}),
}));

it("maps each pinned catalog version once and never claims a similarly named fallback", () => {
	const ids = new Set(INDEPENDENT_TRANSITIONS.map(({ id }) => id));
	const nativeIds = new Set(
		INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId)
	);
	expect(ids.size).toBe(INDEPENDENT_TRANSITIONS.length);
	expect(nativeIds.size).toBe(ids.size);
	expect(ids.size).toBeGreaterThanOrEqual(63);
	const stableNames = new Map([
		["横向模糊", "horizontal-blur"],
		["故障抖动", "glitch-bands"],
	]);
	for (const preset of INDEPENDENT_TRANSITIONS) {
		const { id, nativeId, localizedName, packageHash, defaultDuration } =
			preset;
		expect(
			JIANYING_TRANSITIONS.find((item) => item.id === nativeId)
		).toMatchObject({
			localizedName,
			metadataMd5: packageHash,
			defaultDuration,
			runtimeKind: "transition-segment",
		});
		expect(resolveIndependentPreset({ value: id })).toBe(preset);
		expect(resolveIndependentPreset({ value: nativeId })).toBeUndefined();
		// Old CLI commands keep the first registered version of a translated name.
		expect(resolveIndependentPreset({ value: localizedName })?.id).toBe(
			stableNames.get(localizedName) ?? id
		);
		const request = {
			presetId: nativeId,
			engine: "jianying-local",
			packageHash,
		};
		expect(resolveIndependentTimelinePreset(request)).toBe(
			id === "seq-convergence" ? undefined : preset
		);
		expect(
			resolveIndependentTimelinePreset({ ...request, engine: "qcut" })
		).toBeUndefined();
		expect(() =>
			resolveIndependentTimelinePreset({ ...request, packageHash: undefined })
		).toThrow(/missing/);
		expect(() =>
			resolveIndependentTimelinePreset({ ...request, packageHash: "bad" })
		).toThrow(/changed/);
	}
	for (const { id, metadataMd5 } of JIANYING_TRANSITIONS) {
		if (!nativeIds.has(id))
			expect(
				resolveIndependentTimelinePreset({
					presetId: id,
					engine: "jianying-local",
					packageHash: metadataMd5,
				})
			).toBeUndefined();
	}
	expect(resolveIndependentPreset({ value: "翻篇" })?.id).toBe("card-flip");
	expect(resolveIndependentPreset({ value: "翻页" })?.id).toBe("page-turn");
	expect(resolveIndependentPreset({ value: "横向滑动" })).toMatchObject({
		id: "band-slide",
		nativeId: "jianying-local-7433711910727455242",
		packageHash: "a457b8b49b301708be9a263bfe6852ef",
		defaultDuration: 1.53,
	});
	expect(resolveIndependentPreset({ value: "圆形分割 II" })).toMatchObject({
		id: "circle-split",
		nativeId: "jianying-local-7317206886053319194",
		defaultDuration: 0.8,
	});
	expect(resolveIndependentPreset({ value: "烟雾转场" })).toMatchObject({
		id: "smoke",
		nativeId: "jianying-local-smoke",
		defaultDuration: 1.5,
	});
});

const tools = path.resolve(
	__dirname,
	"../resources/ffmpeg",
	`${process.platform}-${process.arch}`
);
const ffmpeg = path.join(tools, "ffmpeg");
const ffprobe = path.join(tools, "ffprobe");

it("keeps convergence addressable by CLI without overriding a native timeline", () => {
	const previous = INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
	const nativeId = "jianying-local-7308666709932511753";
	try {
		syncRendererMediaPresets({ nativeIds: [nativeId] });
		const manual = resolveIndependentPreset({ value: "seq-convergence" });
		expect(manual?.nativeId).toBe(nativeId);
		const request = { presetId: nativeId, packageHash: manual?.packageHash };
		expect(resolveIndependentTimelinePreset(request)).toBeUndefined();
		expect(
			resolveIndependentTimelinePreset({ ...request, engine: "jianying-local" })
		).toBeUndefined();
		expect(() =>
			resolveIndependentTimelinePreset({ ...request, packageHash: "old" })
		).toThrow(/changed/);
	} finally {
		syncRendererMediaPresets({ nativeIds: previous });
	}
});

const automatic = INDEPENDENT_TRANSITIONS.filter(
	({ id }) => id !== "seq-convergence"
);
const limit = 64;
for (let start = 0; start < automatic.length; start += limit) {
	const batch = automatic.slice(start, start + limit);
	it.skipIf(!existsSync(ffmpeg) || !existsSync(ffprobe))(
		`renders reversed independent cuts ${start + 1}–${start + batch.length} with no private runtime`,
		async () => {
			const root = mkdtempSync(path.join(tmpdir(), "qcut-transition-catalog-"));
			try {
				const width = 128,
					height = 72,
					fps = 12;
				const inputPath = path.join(root, "input.mp4");
				const outputPath = path.join(root, "output.mp4");
				const transitions = batch.map(({ nativeId, packageHash }, index) => ({
					presetId: nativeId,
					packageHash,
					cutTime: (index + 1) / 2,
					duration: 5 / fps,
				}));
				const frames = (transitions.length + 1) * 6;
				execFileSync(ffmpeg, [
					"-v",
					"error",
					"-f",
					"lavfi",
					"-i",
					`testsrc2=s=${width}x${height}:r=${fps}`,
					"-frames:v",
					String(frames),
					"-c:v",
					"libx264",
					inputPath,
				]);
				const rendered: string[] = [];
				const result = await renderJianyingTimelineTransitions({
					request: {
						inputPath,
						outputPath,
						width,
						height,
						fps,
						transitions: transitions.reverse(),
					},
					onProgress: ({ stage, message }) => {
						if (stage === "render") rendered.push(message);
					},
				});
				expect(result.transitionCount).toBe(transitions.length);
				expect(result.frameCount).toBe(frames);
				expect(rendered).toEqual(
					batch.map(({ localizedName }) => `QCut C++ · ${localizedName}`)
				);
				expect(inspectJianyingTransitionRuntime).not.toHaveBeenCalled();
				const decoded = execFileSync(
					ffmpeg,
					[
						"-v",
						"error",
						"-xerror",
						"-i",
						outputPath,
						"-pix_fmt",
						"rgb24",
						"-f",
						"rawvideo",
						"-",
					],
					{ maxBuffer: width * height * 3 * (frames + 1) }
				);
				expect(decoded.byteLength).toBe(frames * width * height * 3);
			} finally {
				rmSync(root, { recursive: true, force: true });
			}
		},
		60000
	);
}
