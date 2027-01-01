// @vitest-environment node
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { beforeAll, expect, it, vi } from "vitest";
import {
	installedMediaIds,
	mediaPreviewKey,
	MEDIA_VERSIONS,
} from "../native-pipeline/transitions/ae-media-catalog";
import {
	MEDIA_CATALOG,
	METAL_CATALOG,
} from "../native-pipeline/transitions/independent-catalog";
import {
	INDEPENDENT_TRANSITIONS,
	type IndependentPreset,
	resolveIndependentPreset,
	resolveIndependentTimelinePreset,
	syncRendererMediaPresets,
	withAvailableMedia,
} from "../native-pipeline/transitions/independent-presets";
import { PROJECTED_VERSIONS } from "../native-pipeline/transitions/projected-versions";
import {
	inspectIndependentRuntime,
	prepareIndependentRuntime,
} from "../native-pipeline/transitions/independent-runtime";

vi.mock("electron", () => ({
	app: { getPath: () => tmpdir(), isPackaged: false },
}));

it("keeps the built-ins and activates only requested, pinned compositions", () => {
	const base = withAvailableMedia({ nativeIds: [] });
	const ids = base.map(({ id }) => id);
	expect(ids).toEqual(
		expect.arrayContaining([
			"horizontal-blur",
			"thriller-flash",
			"dissolving-cubes",
			"window-slide",
			"window-surround",
			"window-flash",
			"speed-push",
			"exposure-push",
			"twister",
			"flash-strips",
			"ripple-dissolve",
			"electric-current",
			"compression-fold",
			"strong-rays",
			"forward-cards",
			"light-rays",
			"camera-tile-rise",
			"camera-space-collage",
			"camera-poly-cube",
			"camera-screen-spin",
			"wave-slide-right",
			"soft-memory",
			"pearl-blur",
			"lua-rgb-flash",
			"lua-triple-flash",
			"camera-tunnel",
			"camera-panel-slice",
			"camera-glass-flip",
			"camera-rebuild",
			"camera-flash-fall",
			"camera-saw-glitch",
			"camera-photo-flip",
			"camera-film-drop",
			"camera-page-glint",
			"camera-blocks",
			"camera-blue-flame",
			"camera-ripple",
			"camera-collapse",
		])
	);
	expect(base.length).toBeGreaterThanOrEqual(118);
	expect(MEDIA_CATALOG.length).toBeGreaterThanOrEqual(221);
	expect(MEDIA_CATALOG.map(({ id }) => id)).toEqual(
		expect.arrayContaining([
			"ae-leaf-window",
			"ae-click",
			"ae-liquid",
			"ae-bite",
			"ae-screen-orbit",
			"ae-metro-arrival",
			"ae-still-glow",
			"ae-neon-pulse",
			"ae-flash-cut",
			"ae-scene-transfer",
			"ae-instant-flip",
			"ae-three-strip-slide",
			"ae-neon-flash-ii",
			"seq-snow-mist",
			"seq-retro-frame",
			"seq-projector",
			"seq-projector-ii",
			"seq-flash-bokeh",
			"seq-reel-roll",
			"ae-bounce-glow",
			"seq-viewfinder",
			"seq-paper-drop",
			"seq-glitch-blur",
			"seq-paper-ball",
			"seq-tv-lines",
			"seq-tv-blocks",
			"seq-black-tiles",
			"seq-snow-glitch",
			"ae-window-drift",
			"ae-window-stack",
			"ae-air-particles",
			"ae-soccer-turn",
			"ae-pop-flash",
			"seq-white-strobe",
			"seq-wave-glitch",
			"ae-flipping-book",
			"ae-page-drop",
			"ae-glitch-collage",
			"ae-shake-dolly",
			"ae-fusion-iris",
			"ae-depth-shake",
			"ae-depth-turn",
			"seq-flow-light",
			"seq-doodle-zoom",
			"seq-paper-pull",
			"seq-app-switch",
			"seq-star-blur",
			"seq-heart-blur",
			"ae-tile-slant",
			"ae-net-shot",
			"ae-cream-cloud",
			"ae-spiral-draw",
			"ae-water-memory",
			"ae-fire-spread",
			"ae-smoke-dissolve",
			"ae-elevator-up",
			"ae-train-arrival",
			"ae-snapshot-push",
			"ae-airplane-ascent",
			"ae-calendar-jump",
			"ae-color-slide",
			"ae-flipping-flash",
			"ae-horizontal-flip",
			"ae-turning-photo",
			"ae-trending-stickers",
			"ae-instant-camera",
			"ae-falling-maple",
			"ae-sliding-film",
			"ae-old-film",
			"ae-white-film",
			"ae-wave-blur",
			"ae-halo-fade",
			"ae-blue-shake",
			"ae-aperture-portal",
			"ae-glitter-points",
			"ae-carousel-click",
			"ae-ring-focus",
			"ae-curtain-bounce",
			"ae-suitcase",
			"ae-anime-smoke",
			"ae-cloud-wipe",
			"ae-swirling-snow",
			"ae-cloud-trail",
			"ae-love-reveal",
			"ae-flame-ring",
			"ae-water-turbulence",
			"ae-water-curtain",
			"ae-football-fly",
			"ae-sparks-burn",
			"ae-folding-paper",
			"ae-graffiti-curtain",
			"ae-zoom-selection",
			"ae-airplane-window",
			"ae-folding-fan",
			"ae-spotlight-sweep",
			"ae-snow-dissolve",
			"ae-spring-flowers",
			"ae-paper-people",
			"ae-tech-screen",
			"ae-water-merge",
			"ae-photo-camera",
			"ae-exit",
			"ae-pixel-interference",
			"ae-frame-border",
			"ae-electric-spark",
			"ae-rainbow-beam",
			"ae-paper-unfold",
			"ae-paper-curl",
			"ae-rectangle-spread",
			"ae-rose-petals",
			"ae-window-open",
			"ae-wave-refraction",
			"ae-newspaper",
			"ae-snow-circle",
		])
	);
	expect(MEDIA_CATALOG).toHaveLength(MEDIA_VERSIONS.length);
	const selected = MEDIA_CATALOG.map(({ nativeId }) => nativeId);
	const all = withAvailableMedia({
		nativeIds: [...selected, ...selected, "unknown"],
	});
	expect(new Set(all.map(({ id }) => id)).size).toBe(
		base.length + MEDIA_VERSIONS.length
	);
	const previous = INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
	try {
		const { nativeId, packageHash, id, localizedName } = MEDIA_CATALOG[0];
		const job = { presetId: nativeId, engine: "jianying-local", packageHash };
		syncRendererMediaPresets({ nativeIds: [nativeId] });
		expect(resolveIndependentPreset({ value: localizedName.trim() })?.id).toBe(
			id
		);
		expect(resolveIndependentTimelinePreset(job)?.id).toBe(id);
		expect(() =>
			resolveIndependentTimelinePreset({ ...job, packageHash: "stale" })
		).toThrow(/changed/);
		syncRendererMediaPresets({ nativeIds: [] });
		expect(resolveIndependentTimelinePreset(job)).toBeUndefined();
		expect(resolveIndependentPreset({ value: id })).toBeUndefined();
	} finally {
		syncRendererMediaPresets({ nativeIds: previous });
	}
});

it("expires revised host previews without flushing unrelated presets", () => {
	for (const id of [
		"window-surround",
		"camera-crane",
		"camera-orbit",
		"spiral-push",
		"dissolve",
		"overlay",
		"stage-open",
		"move-left",
		"move-right",
		"sweep-left",
		"sweep-right",
		"sweep-up",
		"sweep-down",
		"sweep-up-left",
		"sweep-up-right",
		"sweep-down-left",
		"sweep-down-right",
		"move-up",
		"move-down",
		"spin-ccw",
		"spin-cw",
		"zoom-forward",
		"radial-zoom",
		"page-turn",
		"shake-zoom",
		"circle-mask-in",
		"book-unfold",
		"camera-rebuild",
		"camera-collapse",
		"camera-voxel",
		"camera-saw-glitch",
		"camera-tunnel",
		"camera-flash-fall",
		"camera-poly-cube",
		"camera-panel-slice",
		"camera-space-collage",
		"camera-ripple",
		"camera-pivot",
		"camera-blinds",
		"camera-slices",
		"camera-fly",
		"camera-steps",
		"camera-blocks",
		"camera-spring",
		"camera-photo-flip",
		"camera-film-drop",
		"camera-shutters",
		"soft-memory",
		"wave-slide-right",
		"pearl-blur",
		"sticky-note",
		"horizontal-lines",
		"vertical-lines",
		"glitch",
		"light-rays",
		"strong-rays",
		"lua-grand-disc",
		"exposure-white",
		"flash-white",
		"flash-black",
		"wave-light",
		"diagonal-scan",
		"flash-strips",
	]) {
		const key = mediaPreviewKey({ id });
		expect(key).not.toEqual(id);
		expect(key).toEqual(mediaPreviewKey({ id }));
	}
	for (const id of ["move-left", "move-right"]) {
		for (const previous of ["raster-seam-v1", "quintic-sampler-v2"]) {
			expect(mediaPreviewKey({ id })).not.toEqual([id, previous]);
		}
	}
	for (const [id, previous] of [
		["camera-crane", "folded-panels-v1"],
		["camera-orbit", "coplanar-depth-v1"],
		["camera-rebuild", "orbit-depth-v1"],
		["camera-poly-cube", "prism-light-v1"],
		["camera-poly-cube", "prism-light-v2"],
		["camera-saw-glitch", "face-coverage-v1"],
		["wave-slide-right", "streak-sampling-v1"],
		["move-up", "motion-pass-v1"],
		["move-down", "motion-pass-v1"],
		["move-up", "measured-seam-v1"],
		["move-down", "measured-seam-v1"],
	]) {
		expect(mediaPreviewKey({ id })).not.toEqual([id, previous]);
	}
	expect(mediaPreviewKey({ id: "page-turn" })).not.toEqual([
		"page-turn",
		"raster-curl-v1",
	]);
	expect(mediaPreviewKey({ id: "forward-cards" })).toEqual([
		"forward-cards",
		"straight-fxaa-v4",
	]);
	expect(mediaPreviewKey({ id: "card-trail" })).toEqual([
		"card-trail",
		"tilted-extent-v2",
	]);
	for (const id of [
		"camera-screen-spin",
		"camera-tile-rise",
		"camera-space-collage",
	]) {
		expect(mediaPreviewKey({ id })).toEqual([id, "scatter-layout-v3"]);
	}
	for (const id of [
		"camera-roll",
		"camera-blocks",
		"camera-crane",
		"camera-pivot",
	]) {
		expect(mediaPreviewKey({ id })).toEqual([id, "projected-sampling-v4"]);
	}
	for (const [id, version] of [
		["camera-page-glint", "panel-visibility-v1"],
		["box-open", "panel-visibility-v1"],
		["card-push", "panel-visibility-v1"],
		["square-tumble", "panel-visibility-v1"],
		["dissolving-cubes", "panel-visibility-v1"],
		["ring-pulse", "ring-clock-v1"],
		["stagger-pan", "stagger-clock-v1"],
		["radial-scan", "radial-coverage-v1"],
		["speed-push", "canvas-phase-v1"],
		["exposure-push", "canvas-phase-v1"],
		["strong-rays", "displaced-edge-v2"],
		["lua-grand-disc", "spin-sampling-v2"],
	]) {
		expect(mediaPreviewKey({ id })).toEqual([id, version]);
	}
	for (const id of ["camera-photo-flip", "camera-film-drop"]) {
		expect(mediaPreviewKey({ id })).toEqual([id, "script-clock-v2"]);
	}
	expect(mediaPreviewKey({ id: "camera-poly-cube" })).toEqual([
		"camera-poly-cube",
		"thin-panels-v4",
	]);
	expect(mediaPreviewKey({ id: "camera-flash-fall" })).toEqual([
		"camera-flash-fall",
		"film-grain-v4",
	]);
	expect(mediaPreviewKey({ id: "camera-tunnel" })).toEqual([
		"camera-tunnel",
		"tunnel-clock-v4",
	]);
	expect(mediaPreviewKey({ id: "sticky-note" })).toEqual([
		"sticky-note",
		"paper-sampling-v2",
	]);
	for (const id of ["camera-panel-slice", "camera-spring"]) {
		expect(mediaPreviewKey({ id })).toEqual([id, "projected-tiles-v3"]);
	}
	expect(mediaPreviewKey({ id: "circle-mask" })).toBe("circle-mask");
	expect(mediaPreviewKey({ id: "static-flash" })).toBe("static-flash");
	expect(mediaPreviewKey({ id: "lua-rgb-flash" })).toBe("lua-rgb-flash");
	expect(mediaPreviewKey({ id: "book-unfold" })).not.toEqual([
		"book-unfold",
		"hinge-sampling-v1",
	]);
	expect(mediaPreviewKey({ id: undefined })).toBeUndefined();
});

it("enables only the Metal projections validated by the host", () => {
	expect(METAL_CATALOG.map(({ id }) => id)).toEqual(
		expect.arrayContaining([
			"particle-field",
			"pulse-sparks",
			"neon-shards",
			"prism-scatter",
			"ice-burst",
			"bloom-tiles",
			"bubble-blur",
			"ember-square",
			"ripple-flow",
			"lens-pull",
			"vertical-glow",
			"wave-light",
			"pivot-shake",
			"pivot-shake-ii",
			"shake-zoom",
		])
	);
	expect(PROJECTED_VERSIONS.length).toBeGreaterThanOrEqual(91);
	expect(METAL_CATALOG.length).toBeGreaterThanOrEqual(
		18 + PROJECTED_VERSIONS.length
	);
	const byId = new Map(METAL_CATALOG.map((preset) => [preset.id, preset]));
	expect(byId.size).toBe(METAL_CATALOG.length);
	for (const [id, nativeId, packageHash] of PROJECTED_VERSIONS) {
		expect(byId.get(id)).toMatchObject({ nativeId, packageHash });
	}
	const base = withAvailableMedia({ nativeIds: [] });
	for (const preset of METAL_CATALOG) {
		const selected = withAvailableMedia({
			nativeIds: [preset.nativeId, preset.nativeId],
		});
		expect(selected).toEqual([...base, preset]);
		expect(base.some(({ id }) => id === preset.id)).toBe(false);
	}
	expect(base.map(({ id }) => id)).toEqual(
		expect.arrayContaining([
			"camera-orbit",
			"camera-crane",
			"chroma-cw",
			"spin-ccw-ii",
			"abstract-foreground-ii",
		])
	);
});

it("preserves named legacy sequence IDs alongside the new local overlays", () => {
	const sequences = MEDIA_CATALOG.filter(({ id }) => id.startsWith("seq-"));
	expect(sequences.length).toBeGreaterThanOrEqual(61);
	expect(sequences.find(({ id }) => id === "seq-white-ink")?.nativeId).toBe(
		"jianying-local-white-ink"
	);
	expect(sequences.map(({ id }) => id)).toEqual(
		expect.arrayContaining([
			"seq-ice-crystal",
			"seq-flare",
			"seq-beam",
			"seq-film",
			"seq-iris-shutter",
			"seq-blink",
			"seq-entry-frame",
			"seq-fog",
			"seq-camera-ii",
			"seq-cute-burst",
			"seq-snow-slide",
			"seq-burn",
			"seq-burn-ii",
			"seq-burn-iii",
		])
	);
});

function writeFixture({
	root,
	preset,
	version = preset.packageHash,
	corrupt = false,
	truncate = false,
}: {
	root: string;
	preset: IndependentPreset;
	version?: string;
	corrupt?: boolean;
	truncate?: boolean;
}) {
	const text = Buffer.from(
		preset.id.startsWith("seq-")
			? "overlay 1 0 0 0.5\n"
			: "1 0 A 1 1\nB alpha 0 cover 1 0 60 0 0 1 1 linear 1 round 0 2 0\n0 0 0 0 0 1 0 1 0 1\n"
	);
	const frame = deflateSync(Buffer.from([0, 0, 0, 128]));
	if (corrupt) frame[0] = 0;
	const meta = Buffer.alloc(16);
	meta.writeUInt32LE(1, 0);
	meta.writeUInt32LE(1, 4);
	meta.writeUInt32LE(1, 8);
	meta.writeUInt32LE(frame.length, 12);
	const length = 128 + text.length + meta.length + frame.length;
	const header = Buffer.from(
		`QCUTAE1 ${preset.id} ${version} ${length}`.padEnd(127) + "\n"
	);
	writeFileSync(
		path.join(root, `${preset.id}.qcae`),
		Buffer.concat([header, text, meta, frame], length - Number(truncate))
	);
}

it.runIf(process.platform === "darwin")(
	"expires revised plate previews and still observes archive replacement",
	() => {
		const root = mkdtempSync(path.join(tmpdir(), "qcut-plate-"));
		try {
			vi.stubEnv("QCUT_TRANSITION_MEDIA_ROOT", root);
			for (const [id, revision] of [
				["ae-airplane-ascent", "composition-time-v1"],
				["ae-balloon-party", "composition-time-v1"],
				["ae-bounce-glow", "graph-precision-v1"],
				["ae-chalk-wipe", "composition-time-v1"],
				["ae-cherry-blossom", "composition-time-v1"],
				["ae-cloud-trail", "graph-precision-v1"],
				["ae-flower-burst", "composition-time-v1"],
				["ae-frame-border", "composition-time-v1"],
				["ae-light-dissolve", "composition-time-v1"],
				["ae-neon-flash-ii", "graph-precision-v1"],
				["ae-page-drop", "graph-precision-v1"],
				["ae-photo-camera", "shutter-coverage-v1"],
				["ae-pixel-interference", "composition-time-v1"],
				["ae-ripple-glitch", "graph-precision-v1"],
				["ae-sakura-flutter", "composition-time-v1"],
				["ae-scattered-snow", "composition-time-v1"],
				["ae-snapshot-push", "shutter-precision-v1"],
				["ae-spring-flowers", "flower-contour-v1"],
				["ae-tilt-reveal", "composition-time-v1"],
				["seq-tunnel", "tunnel-sampling-v1"],
				["seq-alarm", "filtered-plate-v1"],
				["seq-ice-crystal", "filtered-plate-v1"],
				["seq-light-sweep", "filtered-plate-v1"],
				["seq-paper-drop", "rgba8-q4-texel"],
				["ae-shake-dolly", "travel-shutter-v1"],
				["ae-pop-flash", "composition-time-v1"],
				["seq-flip-rush", "viewport-grade-v3"],
				["seq-thermal", "filtered-sequence-v2"],
				["seq-peel", "peel-raster-v2"],
				["ae-bamboo-leaves", "texture-cut-v1"],
				["ae-tide", "texture-cut-v1"],
				["ae-newspaper", "texture-cut-v1"],
				["ae-flame-burst", "texture-cut-v1"],
				["ae-curtain-bounce", "axis-dither-v1"],
				["ae-depth-shake", "axis-dither-v1"],
				["ae-bite", "curved-matte-v2"],
				["ae-wave-blur", "inflate-mesh-v2"],
				["ae-glitch-collage", "luma-ramp-v1"],
				["seq-convergence", "sequence-clock-v5"],
				["seq-gold-dust", "particle-frequency-v2"],
				["seq-camera-flash", "badge-coverage-v1"],
				["ae-water-overlap", "packed-lens-v2"],
				["ae-calendar-jump", "incoming-glow-v1"],
				["ae-comic-tear", "print-grid-v2"],
				["seq-spring-flare", "filtered-sequence-v3"],
				["ae-window-stack", "panel-projection-v1"],
				["ae-window-drift", "panel-projection-v1"],
				["ae-curtain-grid", "filtered-fxaa-v3"],
				["ae-click", "gaussian-grid-v1"],
				["ae-memory-slide", "slide-chain-v1"],
				["seq-snow-glitch", "filtered-plate-v1"],
				["seq-tv-lines", "filtered-plate-v1"],
				["seq-film-hold", "filtered-plate-v1"],
				["ae-rectangle-spread", "rectangle-clock-v1"],
				["ae-gear-fade", "filtered-composite-v1"],
				["ae-glitch-scan", "filtered-composite-v1"],
				["seq-lightning", "lightning-gate-v1"],
				["ae-horizontal-flip", "projected-shutter-v2"],
				["ae-fusion-iris", "aperture-sampling-v2"],
				["ae-glitter-points", "aperture-sampling-v2"],
				["ae-comic-sheet", "comic-visibility-v1"],
				["ae-screen-orbit", "orbit-projection-v1"],
				["ae-liquid", "liquid-clock-v2"],
				["ae-sliding-film", "sliding-clock-v2"],
				["ae-ripple-prism", "prism-coverage-v1"],
				["ae-tech-screen", "screen-sampling-v2"],
				["ae-ring-dispersion", "dispersion-sampling-v2"],
				["ae-instant-camera", "window-path-v1"],
				["ae-flipping-flash", "window-path-v2"],
				["ae-trending-stickers", "portrait-track-v1"],
				["ae-carousel-click", "window-silhouette-v4"],
				["ae-swipe-open", "window-extent-v3"],
				["ae-instant-photo", "photo-shutter-v2"],
				["ae-pop-card", "card-clock-v2"],
				["ae-dust-dissolve", "particle-raster-v6"],
				["ae-graffiti-curtain", "split-plate-v1"],
				["ae-paper-unfold", "composition-time-v1"],
				["ae-paper-curl", "composition-time-v1"],
			]) {
				const preset = MEDIA_CATALOG.find((entry) => entry.id === id);
				if (!preset) throw new Error(`Missing test plate ${id}`);
				writeFixture({ root, preset });
				const key = mediaPreviewKey({ id });
				expect(key?.slice(0, 2)).toEqual([id, revision]);
				renameSync(
					path.join(root, `${id}.qcae`),
					path.join(root, `${id}.previous`)
				);
				writeFixture({ root, preset });
				expect(mediaPreviewKey({ id })).not.toEqual(key);
			}
		} finally {
			vi.unstubAllEnvs();
			rmSync(root, { recursive: true, force: true });
		}
	}
);

it.runIf(process.platform === "darwin")(
	"resolves bundled graphs, user plates and an exclusive override in preview and discovery",
	() => {
		const root = mkdtempSync(path.join(tmpdir(), "qcut-media-"));
		const graphs = path.join(root, "bin", "transition-graphs");
		const local = path.join(
			root,
			"Library",
			"Application Support",
			"QCut",
			"TransitionMedia",
			"v1"
		);
		const isolated = path.join(root, "isolated");
		const graph = MEDIA_CATALOG.find(({ id }) => id === "ae-bounce-glow");
		const paper = MEDIA_CATALOG.find(({ id }) => id === "seq-paper-drop");
		if (!graph || !paper) throw new Error("Missing graph or user plate");
		try {
			vi.stubEnv("HOME", root);
			vi.stubEnv("QCUT_TRANSITION_MEDIA_ROOT", "");
			vi.stubGlobal(
				"process",
				Object.assign(Object.create(process), { resourcesPath: root })
			);
			for (const dir of [graphs, local, isolated])
				mkdirSync(dir, { recursive: true });
			writeFixture({ root: graphs, preset: graph });
			writeFixture({ root: local, preset: paper });
			writeFixture({ root: local, preset: graph, version: "0".repeat(32) });
			expect(installedMediaIds()).toEqual([graph.nativeId, paper.nativeId]);
			const key = mediaPreviewKey({ id: graph.id });
			for (const id of ["ae-fusion-iris", "ae-wave-blur"]) {
				const preset = MEDIA_CATALOG.find((entry) => entry.id === id);
				if (!preset) throw new Error(`Missing bundled graph ${id}`);
				writeFixture({ root: graphs, preset });
				const bundled = mediaPreviewKey({ id });
				writeFixture({ root: local, preset });
				expect(mediaPreviewKey({ id })).toEqual(bundled);

				const file = path.join(local, `${id}.qcae`);
				writeFileSync(file, Buffer.alloc(1024));
				const withTextures = mediaPreviewKey({ id });
				expect(withTextures).not.toEqual(bundled);
				expect(mediaPreviewKey({ id })).toEqual(withTextures);
				writeFileSync(file, Buffer.alloc(1025));
				expect(mediaPreviewKey({ id })).not.toEqual(withTextures);
				rmSync(file);
				expect(mediaPreviewKey({ id })).toEqual(bundled);
			}
			expect(mediaPreviewKey({ id: graph.id })).toEqual(key);
			vi.stubEnv("QCUT_TRANSITION_MEDIA_ROOT", isolated);
			expect(installedMediaIds()).toEqual([]);
			writeFixture({ root: isolated, preset: graph });
			expect(installedMediaIds()).toEqual([graph.nativeId]);
			expect(mediaPreviewKey({ id: graph.id })).not.toEqual(key);
		} finally {
			vi.unstubAllGlobals();
			vi.unstubAllEnvs();
			rmSync(root, { recursive: true, force: true });
		}
	}
);

const bin = path.resolve(
	__dirname,
	"../resources/ffmpeg",
	`darwin-${process.arch}`
);
const canProbeHost =
	process.platform === "darwin" &&
	existsSync(path.join(bin, "ffmpeg")) &&
	existsSync(path.join(bin, "ffprobe"));

beforeAll(async () => {
	if (canProbeHost) await prepareIndependentRuntime();
}, 180_000);

it.skipIf(!canProbeHost)(
	"quarantines a corrupt plate without disabling the host and recognizes repaired media",
	async () => {
		const root = mkdtempSync(path.join(tmpdir(), "qcut-ae-"));
		const previous = INDEPENDENT_TRANSITIONS.map(({ nativeId }) => nativeId);
		const [healthy, damaged, wrong, partial] = MEDIA_CATALOG;
		const [sequence, broken] = MEDIA_CATALOG.filter(({ id }) =>
			id.startsWith("seq-")
		);
		try {
			vi.stubEnv("QCUT_TRANSITION_MEDIA_ROOT", root);
			writeFixture({ root, preset: healthy });
			writeFixture({ root, preset: damaged, corrupt: true });
			writeFixture({ root, preset: wrong, version: "0".repeat(32) });
			writeFixture({ root, preset: partial, truncate: true });
			writeFixture({ root, preset: sequence });
			writeFixture({ root, preset: broken, corrupt: true });
			expect(installedMediaIds()).toEqual([
				healthy.nativeId,
				damaged.nativeId,
				sequence.nativeId,
				broken.nativeId,
			]);
			const result = await inspectIndependentRuntime();
			expect(result.verifiedPresets).toContain("horizontal-blur");
			expect(result.verifiedPresets).toContain(healthy.id);
			expect(result.verifiedPresets).toContain(sequence.id);
			expect(result.unavailablePresets).toEqual([damaged.id, broken.id]);
			expect(resolveIndependentPreset({ value: damaged.id })).toBeUndefined();
			const id = damaged.id;
			const oldKey = mediaPreviewKey({ id });
			expect(mediaPreviewKey({ id })).toEqual(oldKey);
			expect(mediaPreviewKey({ id: "horizontal-blur" })).toBe(
				"horizontal-blur"
			);
			renameSync(
				path.join(root, `${id}.qcae`),
				path.join(root, "previous.qcae")
			);
			writeFixture({ root, preset: damaged });
			expect(mediaPreviewKey({ id })).not.toEqual(oldKey);
			writeFixture({ root, preset: broken });
			const recovered = await inspectIndependentRuntime();
			expect(recovered.unavailablePresets).toEqual([]);
			expect(recovered.verifiedPresets).toContain(damaged.id);
			expect(resolveIndependentPreset({ value: damaged.id })).toEqual(damaged);
		} finally {
			vi.unstubAllEnvs();
			syncRendererMediaPresets({ nativeIds: previous });
			rmSync(root, { recursive: true, force: true });
		}
	},
	60000
);
