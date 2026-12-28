import { cameraCube } from "./camera-skin.js";
import type { openPanel, panelAssets } from "./face-panel.js";
import { TORN_PAPER } from "./face-torn-paper-preset.js";
import { paperMotion } from "./face-torn-paper-motion.js";
import { decodeViewfinder } from "./face-viewfinder.js";
import { layerGraph } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { fragment, materialGlsl } from "./seek-graph.js";
import type { openTextureSequences } from "./seek-stream.js";
import { screenParams } from "./seek-edge-pass.js";

type Options = Pick<
	Parameters<typeof openPanel>[0],
	"width" | "height" | "signal" | "readFace" | "values"
> & {
	file: string;
	assets: NonNullable<Awaited<ReturnType<typeof panelAssets>>>;
	streams: NonNullable<Awaited<ReturnType<typeof openTextureSequences>>>;
};

function paperPass({ bytes, mask = false }: { bytes: Buffer; mask?: boolean }) {
	return fragment({ bytes })
		.replace(
			"#define v_uv vUv",
			`
 uniform vec2 paperScreen;
 vec2 paperLocal(){
  vec2 xy=vUv*paperScreen-qClock.xy;
  float a=radians(qClock.w), c=cos(a),s=sin(a);
  return mat2(c,-s,s,c)*xy;
 }
 #define v_uv ${mask ? "vUv" : "(.5+paperLocal()/(paperScreen*qClock.z))"}
 `
		)
		.replace(
			"#define v_uv1 vUv",
			`#define v_uv1 (.5+vec2(1.,-1.)*paperLocal()/${mask ? "vec2(qClock.z,qExtra.x)" : "(max(paperScreen.x,paperScreen.y)*qClock.z)"})`
		);
}

export async function openTornPaper({
	file,
	assets,
	width,
	height,
	signal,
	readFace,
	values,
	streams,
}: Options) {
	if (!assets.cube) throw new Error("Missing paper color table.");
	const cube = cameraCube({ bytes: assets.cube });
	const textures = TORN_PAPER.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		textures.map((size, index) =>
			decodeViewfinder({ png: assets.images[index], ...size, signal })
		)
	);
	const [speed = 0.35, filter = 1, texture = 1] = values;
	const move = paperMotion({ width, height, speed });
	let now: ReturnType<typeof move>;
	const graph = layerGraph({ width, height });
	const unit = 720 / Math.min(width, height);
	const paperScreen = [width * unit, height * unit];
	const [background, foreground, edge, cross, grade] = assets.shaders;
	const base = graph.stage({
		source: paperPass({ bytes: background }),
		inputs: { u_base: 0, u_src1: -1 },
		uniforms: { paperScreen, u_opacity1: texture },
		clock: () => now.background,
	});
	const closeup = graph.stage({
		source: paperPass({ bytes: foreground }),
		inputs: { u_base: 0, u_src1: -2, u_src2: -3 },
		uniforms: { paperScreen, u_opacity1: texture, u_opacity2: texture },
		clock: () => now.foreground,
	});
	const paper = graph.stage({
		source: paperPass({ bytes: edge, mask: true }),
		inputs: { u_dst0: base, u_dst1: closeup, u_msk1: -5, u_src1: -6 },
		uniforms: { paperScreen },
		clock: () => now.paper,
	});
	const graded = graph.stage({
		source: materialGlsl({ bytes: grade })
			.replace("#version 300 es", "#version 410 core")
			.replace("in vec2 uv0;", "in vec2 vUv;\n#define uv0 vUv\n"),
		inputs: { VIDEO: paper, u_albedo: -4 },
		uniforms: { uniAlpha: filter },
	});
	graph.stage({
		source: fragment({ bytes: cross, replace: { firstIn: "qClock.x" } }),
		inputs: { nowImageTexture: graded },
		history: { lastImageTexture: { cache: 0, age: 1 } },
		uniforms: { u_ScreenParams: screenParams({ width, height }), scanH: 2.8 },
		clock: () => [Number(now.first)],
	});
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels: [...pixels, cube.pixels],
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures: [...textures, cube.texture, ...streams.textures],
			history: [{ source: graded, depth: 1, stride: 1 }],
		},
		prepare: async ({ input, seconds, duration }) => {
			now = move({ sample: await readFace({ input, seconds }), seconds });
			const timing = graph.timing({ time: seconds, seconds, duration });
			return streams.prepare({
				seconds,
				timing: Buffer.concat([timing, Buffer.of(now.first ? 0 : 2)]),
				indices: [now.index, now.index],
			});
		},
	});
}
