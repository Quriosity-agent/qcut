import { spriteStream } from "./contour-sprites.js";
import { layerGraph } from "./layer-composition.js";
import { layerLayout } from "./layer-layout.js";
import { primedClipFrame } from "./clip-clock.js";
import { matteSampler } from "./matte-resize.js";
import { createStripReader } from "./matte-strip.js";
import { remap } from "./plate.js";
import { portraitCutout } from "./portrait-cutout.js";
import type { PORTRAIT_RAYS } from "./portrait-rays-presets.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";

interface Rays {
	frameRate: number;
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	profile: (typeof PORTRAIT_RAYS)[number];
	script: Buffer;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}
export function rayFrame({
	seconds,
	frameRate,
}: {
	seconds: number;
	frameRate: number;
}) {
	// The animation ends at the last sample's PTS. Keep the microsecond tick at loop boundaries.
	const end = 71 * 1e6;
	return primedClipFrame({
		seconds,
		frameRate,
		period: 71 / 24,
		position: ({ time }) => {
			const ticks = Math.round(time * 1e6) * 24;
			const progress = (ticks % end) / (72 * 1e6);
			return {
				lap: Math.floor(ticks / end),
				offset: Math.round(remap({ progress }) * 72),
			};
		},
	});
}
export function portraitRaysGraph({
	frameRate,
	width,
	height,
	maskWidth,
	maskHeight,
	profile,
	script,
	shaders,
	values,
}: Rays) {
	if (
		shaders.length !== 3 ||
		values.some((x) => x !== undefined && !(x >= 0 && x <= 1))
	)
		throw new RangeError("Invalid spotlight controls.");
	const graph = layerGraph({ width, height });
	const { name, pose } = layerLayout({
		animation: script,
		width,
		height,
		graph,
	}).placement({ id: 109 });
	const clip = profile.clips.find((x) => x.aspect === name);
	if (!clip) throw new Error("Missing spotlight footage.");
	const [size = 0.5, alpha = 0.5] = values;
	const scale = 2 * size * pose.scale;
	const rays = graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { u_seqTexture: -4 },
		uniforms: {
			u_yFlip: 1,
			u_convertAlpha: 0,
			u_ScreenParams: screenParams({ width, height }),
			u_scale: [scale, scale],
			u_rotation: 0,
			u_position: [pose.x - 0.5, pose.y - 0.5],
			u_pivot: [pose.pivotX - 0.5, pose.pivotY - 0.5],
			u_seqTexSize: [clip.width / 2, clip.height],
			u_cropType: 1,
			u_edgeType: 3,
			u_opacity: alpha * 2,
		},
	});
	const background = graph.blend({ background: 0, foreground: rays });
	const person = portraitCutout({
		graph,
		width,
		height,
		bytes: shaders[0],
		threshold: 0.734,
		feather: 0,
		maskAlpha: true,
	});
	const contourScale = Math.min(
		128 / Math.min(maskWidth, maskHeight),
		416 / Math.max(maskWidth, maskHeight)
	);
	const grid = {
		width: Math.round(maskWidth * contourScale),
		height: Math.round(maskHeight * contourScale),
	};
	const resize = matteSampler({
		input: { width: maskWidth, height: maskHeight },
		output: grid,
	});
	const trace = createStripReader({
		...grid,
		expand: 4,
		radius: 1.536,
		smooth: 3,
	});
	const data = spriteStream({
		capacity: 16384,
		stride: 5,
		vertexBody: `
  if(readValue(sprite*5+4)<.5)return;
  int i=(sprite+1)*5;
  vec4 nextPair=vec4(readValue(i),readValue(i+1),readValue(i+2),readValue(i+3));
  vec4 pair=mix(data,nextPair,coord.x);
  gl_Position=vec4(mix(pair.xy,pair.zw,coord.y),0.,1.);`,
	});
	let count = 0;
	const outlined = graph.stage({
		geometry: data.geometry,
		depthClear: "particles",
		vertex: data.vertex,
		source: fragment({ bytes: shaders[1] }),
		inputs: { qParticleBase: person, positions: -2, u_stripTex: -3 },
		uniforms: { u_opacity: 1 },
		clock: () => [count],
	});
	graph.blend({ background, foreground: outlined });
	return {
		...graph,
		data,
		clips: [clip],
		update({ bytes }: { bytes: Uint8Array }) {
			count = trace({ bytes: resize({ mask: bytes }), slots: data.slots });
		},
		indices: ({ seconds }: { seconds: number }) => [
			rayFrame({ seconds, frameRate }),
		],
	};
}
