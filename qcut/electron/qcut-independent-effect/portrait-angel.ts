import { fragment } from "./seek-graph.js";
import { layerGraph } from "./layer-composition.js";
import { bodyFrameTime } from "./body-anchor-motion.js";
import { seekSeconds } from "./effect-clock.js";
import { angularContour, sweepAngle } from "./portrait-contour.js";
import { faceSurface } from "./face-surface.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { bodyFacePlane } from "./body-face-plane.js";
import type { PORTRAIT_ANGELS } from "./portrait-angel-presets.js";

type Angel = (typeof PORTRAIT_ANGELS)[number];
type Controls = {
	profile: Angel;
	values: readonly (number | undefined)[];
	frameRate: number;
};
function animationRate({ profile, values }: Controls) {
	return 0.5 + 1.5 * (values[0] ?? profile.defaultValue);
}
export function angelFinished(settings: Controls) {
	const flowers = settings.profile.streams[1];
	const rate = animationRate(settings);
	const until = Math.max(7, 3 + flowers.strips[0].frames / flowers.fps);
	return ({ seconds }: { seconds: number }) =>
		seekSeconds({ seconds }) * rate >= until;
}
export function angelMotion(settings: Controls) {
	const { profile, frameRate } = settings;
	const speed = animationRate(settings);
	const outline = sweepAngle({ duration: 6 });
	const [ribbon, flowers] = profile.streams;
	const count = flowers.strips[0].frames;
	const ribbonFrames = ribbon.strips[0].frames;
	let time = 0,
		ribbonTime = 0,
		flowerTime = 0,
		ribbonFrame = 0;
	const hasFlowers = () => flowerTime >= 0 && flowerTime < count / flowers.fps;
	function flowerFrame() {
		if (!hasFlowers()) return 0;
		// A zero seek on activation lets the sequence clock advance once.
		return Math.floor((flowerTime || 1 / frameRate) * flowers.fps) % count;
	}
	return {
		update({ seconds }: { seconds: number }) {
			time = bodyFrameTime({ seconds, frameRate }) * speed;
			const elapsed = seekSeconds({ seconds }) * speed - 1;
			outline.update({ time: elapsed });
			ribbonTime = elapsed - 3;
			// The sequence advances one host tick before the material toggles its visibility.
			const sampleTime = time - 4;
			if (sampleTime >= 0 && sampleTime < 1.5) {
				ribbonFrame =
					sampleTime === 0
						? Math.floor(ribbon.fps / frameRate) % ribbonFrames
						: Math.floor((sampleTime * ribbonFrames) / 1.5);
			} else if (ribbonTime >= 0 && ribbonTime < 1.5) {
				ribbonFrame =
					(ribbonFrame + Math.floor(ribbon.fps / frameRate)) % ribbonFrames;
			} else ribbonFrame = 0;
			flowerTime = time - 3;
		},
		ring: () => time > 0 && time < 3,
		garland: hasFlowers,
		sweep: () =>
			ribbonTime <= -3 || ribbonTime >= 3
				? [0, 0, 0]
				: [...outline.get(), Number(ribbonTime >= 0 && ribbonTime < 1.5)],
		indices: () => [ribbonFrame, flowerFrame()],
	};
}

export function portraitAngelGraph({
	profile,
	values,
	frameRate,
	shaders,
	width,
	height,
	readFace,
	mesh,
}: Controls & {
	shaders: readonly Buffer[];
	width: number;
	height: number;
	readFace?: () => FacePropSample | null;
	mesh?: Buffer;
}) {
	if (!mesh || !readFace) throw new Error("Missing halo mesh or camera.");
	const graph = layerGraph({ width, height });
	const motion = angelMotion({ profile, values, frameRate });
	const { beam, blur } = angularContour({
		graph,
		shaders,
		width,
		height,
		hue: 0,
		clock: motion.sweep,
		texture: -2,
	});
	const options = { graph, width, height, readFace };
	const ring = faceSurface({
		...options,
		mesh,
		material: shaders[6],
		visible: motion.ring,
		offset: [0, 4.55, 0],
		scale: [0.3, 0.3, 0.3],
	});
	const base = blur({ input: ring, radius: 1.5, nearest: true });
	const glow = blur({ input: base, radius: 0.5 });
	const light = graph.stage({
		source: fragment({ bytes: shaders[7] }),
		inputs: { u_OriTex: ring, u_BlurTex: glow },
		uniforms: {
			oriIntensity: 1,
			bloomIntensity: 1,
			oriColor: [1, 0.9757, 0.7278, 1],
			bloomColor: [1, 0.97454, 0.57225, 1],
		},
	});
	const garland = bodyFacePlane({
		...options,
		bytes: shaders[8],
		texture: -3,
		previous: light,
		visible: motion.garland,
		behind: true,
		premultiplied: true,
		maskTexture: "u_Matting",
		placement: { offset: [0, 2.94, 0], scale: [4, 3.33] },
		hue: 0.7,
	});
	graph.stage({
		source: fragment({ bytes: shaders[9] }),
		inputs: { mainTexture: 0, inputTex: garland, inputTex1: beam },
		uniforms: {},
	});
	return { ...graph, indices: motion.indices, update: motion.update };
}
