import { streamIndex } from "./seek-stream.js";
import { fragment } from "./seek-graph.js";
import { layerGraph } from "./layer-composition.js";
import { bodyFrameTime } from "./body-anchor-motion.js";
import { bodySprite } from "./body-sprite.js";
import { torsoTracker } from "./body-torso.js";
import type { BodyPose } from "./effect-pose.js";
import { contourPasses } from "./portrait-contour.js";
import type { PORTRAIT_SCANS } from "./portrait-scan-presets.js";

type Scan = (typeof PORTRAIT_SCANS)[number];

export function scanMotion({
	profile,
	aspect,
	frameRate,
}: {
	profile: Scan;
	aspect: number;
	frameRate: number;
}) {
	const track = torsoTracker();
	const { fps, strips } = profile.streams[0];
	const { frames } = strips[0];
	let index = 0,
		placement = [0, 0, 0, 0],
		alpha = 0,
		angle = 180;
	return {
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			const time = bodyFrameTime({ seconds, frameRate }) % 3;
			const phase = time / 3;
			angle = 180 + Math.min(120 * Math.sin(Math.PI * phase), 90);
			alpha = Number(
				!(phase >= 0.375 && phase < 0.625 && (phase * 32) % 1 < 0.5)
			);
			const { center, torso } = track({ pose });
			const lit = time < (3 * frames) / fps;
			index = lit
				? streamIndex({
						seconds: time,
						fps,
						frames,
						pingPongFrom: 0,
						indexed: true,
					})
				: 0;
			const size = torso?.scale ?? 0;
			placement =
				center && torso && lit
					? [
							(1 + center.x) / 2,
							(1 + center.y - size * 0.5) / 2,
							size * aspect,
							size,
						]
					: [0, 0, 0, 0];
		},
		indices: () => [index],
		transform: () => placement,
		trace: () => [angle],
		flash: () => [alpha],
	};
}

export function portraitScanGraph({
	profile,
	values,
	frameRate,
	shaders,
	width,
	height,
	readPose,
}: {
	profile: Scan;
	values: readonly (number | undefined)[];
	frameRate: number;
	shaders: readonly Buffer[];
	width: number;
	height: number;
	readPose?: () => BodyPose | null;
}) {
	if (!readPose) throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const motion = scanMotion({ profile, aspect: height / width, frameRate });
	const radius = 0.25 + (values[0] ?? profile.defaultValue);
	const color = values[1] ?? profile.secondaryDefault;
	const { outline, blur } = contourPasses({
		graph,
		shaders,
		width,
		height,
		radius,
		downscale: 4,
	});
	const line = graph.stage({
		source: fragment({ bytes: shaders[4], replace: { radian: "qClock.x" } }),
		inputs: { u_edgeTex: outline },
		uniforms: {
			lineColor1: [1, 0.93389, 0.93389, 1],
			lineColor2: [1, 1, 220 / 255, 1],
		},
		clock: motion.trace,
	});
	const glow = blur({ input: line, radius: 2 * radius, shrink: 2 });
	const sprite = bodySprite({
		graph,
		width,
		height,
		bytes: shaders[6],
		texture: -2,
		previous: 0,
		mask: "behind",
		straight: true,
		clock: motion.transform,
	});
	graph.stage({
		source: fragment({ bytes: shaders[5], replace: { lineAlpha: "qClock.x" } }),
		inputs: { inputTex: 0, effectTex: sprite, u_OriTex: line, u_BlurTex: glow },
		uniforms: {
			bloomIntensity: 2,
			bloomColor1: [1, 56 / 255, 38 / 255, 1],
			bloomColor2: [1, 145 / 255, 38 / 255, 1],
			stron: color,
		},
		clock: motion.flash,
	});
	return {
		...graph,
		indices: motion.indices,
		update: ({ seconds }: { seconds: number }) =>
			motion.update({ seconds, pose: readPose() }),
	};
}
