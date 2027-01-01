import { JIANYING_TRANSITIONS } from "../../jianying-transition/jianying-transition-catalog.js";
import recipes from "./ae-media-recipes.json";
import sequences from "./sequence-recipes.json";

const byResource = new Map(
	JIANYING_TRANSITIONS.map((item) => [item.resourceId, item])
);

export const MEDIA_VERSIONS = [...recipes, ...sequences].flatMap(
	({ id, resourceId, packageHash }) => {
		const item = byResource.get(resourceId);
		return item?.metadataMd5 === packageHash
			? [[id, item.id, packageHash] as const]
			: [];
	}
);

const HEADER_BYTES = 128;

function matchesMediaPack({
	fs,
	file,
	id,
	version,
}: {
	fs: typeof import("node:fs");
	file: string;
	id: string;
	version: string;
}) {
	try {
		const stat = fs.lstatSync(file);
		if (!stat.isFile() || stat.size <= HEADER_BYTES || stat.size > 2 ** 31)
			return false;
		const handle = fs.openSync(file, "r");
		try {
			const header = Buffer.alloc(HEADER_BYTES);
			const expected = `QCUTAE1 ${id} ${version} ${stat.size}`.padEnd(
				HEADER_BYTES - 1
			);
			return (
				fs.readSync(handle, header, 0, HEADER_BYTES, 0) === HEADER_BYTES &&
				header.toString("latin1") === `${expected}\n`
			);
		} finally {
			fs.closeSync(handle);
		}
	} catch {
		return false;
	}
}

// The catalog also runs in a sandboxed renderer. Only the main process and CLI
// may discover files. The renderer receives the installed IDs via inspection.
function mediaDirectory() {
	if (
		typeof process === "undefined" ||
		process.platform !== "darwin" ||
		("type" in process && process.type === "renderer") ||
		typeof process.getBuiltinModule !== "function"
	)
		return;
	const fs = process.getBuiltinModule("node:fs");
	const path = process.getBuiltinModule("node:path");
	const override = process.env.QCUT_TRANSITION_MEDIA_ROOT;
	const graphs =
		!override && process.resourcesPath
			? path.join(process.resourcesPath, "bin", "transition-graphs")
			: undefined;
	const root =
		override ||
		path.join(
			process.getBuiltinModule("node:os").homedir(),
			"Library",
			"Application Support",
			"QCut",
			"TransitionMedia",
			"v1"
		);
	function localPath({ id }: { id: string }) {
		return path.join(root, `${id}.qcae`);
	}
	function mediaPath({ id }: { id: string }) {
		const name = `${id}.qcae`;
		if (graphs && id.startsWith("ae-")) {
			const file = path.join(graphs, name);
			if (fs.lstatSync(file, { throwIfNoEntry: false })) return file;
		}
		return localPath({ id });
	}
	return { fs, mediaPath, localPath };
}

export function installedMediaIds() {
	const directory = mediaDirectory();
	if (!directory) return [];
	const { fs, mediaPath } = directory;
	return MEDIA_VERSIONS.flatMap(([id, nativeId, version]) =>
		matchesMediaPack({ fs, file: mediaPath({ id }), id, version })
			? [nativeId]
			: []
	);
}

// Both preview caches also store built-in effects with unchanged package hashes.
const hostPreviewVersions = new Map([
	["camera-page-glint", "panel-visibility-v1"],
	["box-open", "panel-visibility-v1"],
	["card-push", "panel-visibility-v1"],
	["square-tumble", "panel-visibility-v1"],
	["dissolving-cubes", "panel-visibility-v1"],
	["ring-pulse", "ring-clock-v1"],
	["stagger-pan", "stagger-clock-v1"],
	["radial-scan", "radial-coverage-v1"],
	["window-surround", "projected-panels-v1"],
	["camera-crane", "projected-sampling-v4"],
	["camera-orbit", "snapped-mix-v2"],
	["spiral-push", "precise-angle-v1"],
	["dissolve", "normalized-dissolve-v1"],
	["overlay", "additive-contrast-v1"],
	["stage-open", "stage-projection-v1"],
	["move-left", "backed-push-v3"],
	["move-right", "backed-push-v3"],
	["move-up", "measured-seam-v2"],
	["move-down", "measured-seam-v2"],
	["radial-zoom", "radial-phase-v1"],
	["speed-push", "canvas-phase-v1"],
	["exposure-push", "canvas-phase-v1"],
	["page-turn", "raster-curl-v2"],
	["shake-zoom", "shutter-order-v1"],
	["circle-mask-in", "iris-coverage-v1"],
	["book-unfold", "hinge-depth-v2"],
	["camera-rebuild", "orbit-depth-v2"],
	["camera-collapse", "grid-depth-v1"],
	["camera-voxel", "grid-depth-v1"],
	["camera-saw-glitch", "face-coverage-v3"],
	["camera-roll", "projected-sampling-v4"],
	["camera-tunnel", "tunnel-clock-v4"],
	["camera-flash-fall", "film-grain-v4"],
	["camera-poly-cube", "thin-panels-v4"],
	["camera-panel-slice", "projected-tiles-v3"],
	["camera-space-collage", "scatter-layout-v3"],
	["camera-screen-spin", "scatter-layout-v3"],
	["camera-tile-rise", "scatter-layout-v3"],
	["camera-ripple", "displacement-noise-v1"],
	["camera-pivot", "projected-sampling-v4"],
	["camera-blinds", "snapped-mix-v1"],
	["camera-slices", "snapped-mix-v1"],
	["camera-fly", "snapped-mix-v1"],
	["camera-steps", "snapped-mix-v1"],
	["camera-blocks", "projected-sampling-v4"],
	["camera-spring", "projected-tiles-v3"],
	["camera-photo-flip", "script-clock-v2"],
	["camera-film-drop", "script-clock-v2"],
	["camera-shutters", "raster-depth-v1"],
	["soft-memory", "streak-sampling-v1"],
	["wave-slide-right", "streak-sampling-v2"],
	["pearl-blur", "aperture-sampling-v1"],
	["sticky-note", "paper-sampling-v2"],
	["horizontal-lines", "scan-rounding-v1"],
	["vertical-lines", "scan-rounding-v1"],
	["glitch", "scan-rounding-v1"],
	["light-rays", "filtered-light-v1"],
	["strong-rays", "displaced-edge-v2"],
	["lua-grand-disc", "spin-sampling-v2"],
	["exposure-white", "normalized-flash-v1"],
	["flash-white", "normalized-flash-v1"],
	["flash-black", "normalized-flash-v1"],
	["wave-light", "shake-offset-v1"],
	["diagonal-scan", "dot-rounding-v1"],
	["flash-strips", "strip-coverage-v1"],
	["forward-cards", "straight-fxaa-v4"],
	["card-trail", "tilted-extent-v2"],
]);

for (const id of [
	"sweep-left",
	"sweep-right",
	"sweep-up",
	"sweep-down",
	"sweep-up-left",
	"sweep-up-right",
	"sweep-down-left",
	"sweep-down-right",
	"spin-ccw",
	"spin-cw",
	"zoom-forward",
]) {
	hostPreviewVersions.set(id, "motion-pass-v1");
}

const filteredSequenceModes = new Set([
	"overlay",
	"alpha",
	"straight",
	"straight-wide",
	"matte",
	"flipped",
	"screen",
	"film",
	"flare",
	"add",
	"sweep",
	"black-tiles",
	"compare",
	"doodle-zoom",
	"entry",
	"film-hold",
	"fire-center",
	"fire-side",
	"fire-up",
	"flow-light",
	"fog",
	"matte-add",
	"matte-over",
	"paper-pull",
	"snow-glitch",
	"snow-slide",
	"tv-blocks",
	"tv-lines",
	"convergence",
]);

const mediaPreviewVersions = new Map<string, string>();
for (const { id, mode } of sequences) {
	if (filteredSequenceModes.has(mode ?? "overlay"))
		mediaPreviewVersions.set(id, "filtered-plate-v1");
}

const filteredGraphOps = new Set([
	"fixed-radial-prism",
	"radial-prism",
	"comic-sheet",
	"analog-signal",
	"signal-filter",
	"hue-signal",
	"wave",
	"displace",
]);

function isSplitPlate(layer: object) {
	return "crop" in layer && layer.crop === "split";
}

for (const { id, graph, layers } of recipes) {
	if (graph?.some(({ op }) => op === "gaussian-blur"))
		mediaPreviewVersions.set(id, "gaussian-grid-v1");
	if (graph?.some(({ op }) => op === "split-slide"))
		mediaPreviewVersions.set(id, "slide-chain-v1");
	if (
		layers?.some(
			(layer) => "filter" in layer && layer.filter?.kind === "sharpen"
		) ||
		graph?.some(({ op }) => filteredGraphOps.has(op))
	)
		mediaPreviewVersions.set(id, "filtered-composite-v1");
	if (
		layers?.some(isSplitPlate) ||
		graph?.some((node) => "layers" in node && node.layers?.some(isSplitPlate))
	)
		mediaPreviewVersions.set(id, "split-plate-v1");
	if (graph?.some(({ op }) => op === "pan-shutter"))
		mediaPreviewVersions.set(id, "travel-shutter-v1");
}

mediaPreviewVersions.set("ae-instant-camera", "window-path-v1");
mediaPreviewVersions.set("ae-flipping-flash", "window-path-v2");

for (const id of [
	"seq-box-zoom",
	"seq-freeze-panels",
	"seq-hologram",
	"seq-spring-flare",
]) {
	mediaPreviewVersions.set(id, "filtered-sequence-v3");
}

mediaPreviewVersions.set("seq-thermal", "filtered-sequence-v2");
mediaPreviewVersions.set("seq-peel", "peel-raster-v2");

mediaPreviewVersions.set("seq-convergence", "sequence-clock-v5");
mediaPreviewVersions.set("seq-gold-dust", "particle-frequency-v2");
mediaPreviewVersions.set("seq-camera-flash", "badge-coverage-v1");
mediaPreviewVersions.set("ae-water-overlap", "packed-lens-v2");
mediaPreviewVersions.set("ae-calendar-jump", "incoming-glow-v1");
mediaPreviewVersions.set("ae-comic-tear", "print-grid-v2");

mediaPreviewVersions.set("ae-curtain-grid", "filtered-fxaa-v3");
for (const id of ["ae-window-drift", "ae-window-stack"]) {
	mediaPreviewVersions.set(id, "panel-projection-v1");
}
for (const id of [
	"ae-bamboo-leaves",
	"ae-tide",
	"ae-newspaper",
	"ae-flame-burst",
]) {
	mediaPreviewVersions.set(id, "texture-cut-v1");
}
for (const id of ["ae-curtain-bounce", "ae-depth-shake"]) {
	mediaPreviewVersions.set(id, "axis-dither-v1");
}

mediaPreviewVersions.set("ae-bite", "curved-matte-v2");
mediaPreviewVersions.set("ae-wave-blur", "inflate-mesh-v2");
mediaPreviewVersions.set("ae-glitch-collage", "luma-ramp-v1");
mediaPreviewVersions.set("ae-trending-stickers", "portrait-track-v1");

mediaPreviewVersions.set("seq-flip-rush", "viewport-grade-v3");
mediaPreviewVersions.set("ae-rectangle-spread", "rectangle-clock-v1");
mediaPreviewVersions.set("ae-instant-photo", "photo-shutter-v2");
mediaPreviewVersions.set("ae-pop-card", "card-clock-v2");
mediaPreviewVersions.set("ae-dust-dissolve", "particle-raster-v6");
mediaPreviewVersions.set("ae-carousel-click", "window-silhouette-v4");
mediaPreviewVersions.set("ae-swipe-open", "window-extent-v3");
mediaPreviewVersions.set("seq-lightning", "lightning-gate-v1");
mediaPreviewVersions.set("ae-horizontal-flip", "projected-shutter-v2");
mediaPreviewVersions.set("ae-fusion-iris", "aperture-sampling-v2");
mediaPreviewVersions.set("ae-glitter-points", "aperture-sampling-v2");
mediaPreviewVersions.set("ae-comic-sheet", "comic-visibility-v1");
mediaPreviewVersions.set("ae-screen-orbit", "orbit-projection-v1");
mediaPreviewVersions.set("ae-liquid", "liquid-clock-v2");
mediaPreviewVersions.set("ae-sliding-film", "sliding-clock-v2");
mediaPreviewVersions.set("ae-ripple-prism", "prism-coverage-v1");
mediaPreviewVersions.set("ae-tech-screen", "screen-sampling-v2");
mediaPreviewVersions.set("ae-ring-dispersion", "dispersion-sampling-v2");

for (const id of [
	"ae-airplane-ascent",
	"ae-balloon-party",
	"ae-chalk-wipe",
	"ae-cherry-blossom",
	"ae-flower-burst",
	"ae-frame-border",
	"ae-light-dissolve",
	"ae-paper-curl",
	"ae-paper-unfold",
	"ae-pixel-interference",
	"ae-pop-flash",
	"ae-sakura-flutter",
	"ae-scattered-snow",
	"ae-tilt-reveal",
]) {
	mediaPreviewVersions.set(id, "composition-time-v1");
}
for (const id of [
	"ae-bounce-glow",
	"ae-cloud-trail",
	"ae-neon-flash-ii",
	"ae-page-drop",
	"ae-ripple-glitch",
]) {
	mediaPreviewVersions.set(id, "graph-precision-v1");
}
mediaPreviewVersions.set("ae-photo-camera", "shutter-coverage-v1");
mediaPreviewVersions.set("ae-snapshot-push", "shutter-precision-v1");
mediaPreviewVersions.set("ae-spring-flowers", "flower-contour-v1");
mediaPreviewVersions.set("seq-tunnel", "tunnel-sampling-v1");

function fileRevision({ stats }: { stats: import("node:fs").BigIntStats }) {
	return [stats.dev, stats.ino, stats.size, stats.mtimeNs].map(String);
}

export function mediaPreviewKey({ id }: { id: string | undefined }) {
	if (!id) return id;
	const version = hostPreviewVersions.get(id);
	if (version) return [id, version];
	if (!MEDIA_VERSIONS.some(([preset]) => preset === id)) return id;
	const directory = mediaDirectory();
	if (!directory) return id;
	const { fs, mediaPath } = directory;
	const file = mediaPath({ id });
	// Import replaces the archive atomically. An unchanged source ID can still have new pixels.
	const stats = fs.lstatSync(file, { bigint: true });
	const key = [
		id,
		mediaPreviewVersions.get(id) ?? "rgba8-q4-texel",
		...fileRevision({ stats }),
	];
	if (id !== "ae-fusion-iris" && id !== "ae-wave-blur") return key;
	const candidate = directory.localPath({ id });
	if (candidate === file) return key;

	// The host validates the optional graph textures. Track both inputs without
	// inflating the archive on the editor thread.
	try {
		const local = fs.lstatSync(candidate, {
			bigint: true,
			throwIfNoEntry: false,
		});
		if (
			local?.isFile() &&
			local.size > stats.size &&
			local.size <= 512n * 1024n
		) {
			key.push(
				id === "ae-wave-blur" ? "warp-uv" : "aperture",
				...fileRevision({ stats: local })
			);
		}
	} catch {
		// An unreadable user directory must not disable the bundled graph.
	}
	return key;
}
