import { bodyControls, torso } from "./body-controls.js";
import { bodySprite } from "./body-sprite.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { sequenceFrameIndex } from "./sequence.js";
import { screenParams } from "./seek-edge-pass.js";
import type { BodyPose } from "./effect-pose.js";
import type { BODY_TITLES } from "./body-title-presets.js";
type Title = (typeof BODY_TITLES)[number];
interface Options {
	profile: Title;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	readPose?: () => BodyPose | null;
	shaders: readonly Buffer[];
}
export function titleMotion({
	profile,
	width,
	height,
	values,
}: Omit<Options, "shaders" | "readPose">) {
	const crash = profile.layout === "crash";
	const [speed = 1 / 3, vertical = 0.5, radius = crash ? 1 : 0.5, color = 1] =
		values;
	const { at, shift, size, hue } = bodyControls({
		profile,
		values: [speed, vertical, radius, color],
	});
	const scale = 0.7 * (crash ? 2 * (size - 0.5) : size);
	const { fps, strips } = profile.streams[0];
	const frames = strips[0].frames;
	const end = frames / fps;
	let follow = false,
		armed = false,
		x = 0,
		y = 0,
		index = 0,
		visible = false;
	return {
		update({ seconds, pose }: { seconds: number; pose: BodyPose | null }) {
			const elapsed = at({ seconds });
			visible = elapsed > 0 && elapsed < end;
			if (!visible) {
				armed = false;
				return;
			}
			index = sequenceFrameIndex({
				seconds: 0,
				startOffset: elapsed,
				profile: { fps, frames, hold: true },
			});
			if (pose) {
				const center = torso({ pose });
				if (!armed) follow = !!center;
				if (!follow) {
					x = 0;
					y = shift;
				} else if (center) {
					x = center.x;
					y = shift + (crash ? center.y : 0);
				}
			}
			armed = true;
		},
		transform: () => [
			(x + 1) / 2,
			(y + 1) / 2,
			visible ? (scale * height) / width : 0,
			scale,
			hue,
		],
		indices: () => [index],
	};
}
export function bodyTitleGraph({
	profile,
	width,
	height,
	values,
	shaders,
	readPose,
}: Options) {
	const graph = layerGraph({ width, height });
	const motion = titleMotion({ profile, width, height, values });
	const title = bodySprite({
		graph,
		width,
		height,
		bytes: shaders[0],
		texture: -1,
		previous: 0,
		mask: "none",
		clock: motion.transform,
	});
	const inputs: Record<string, number> = {
		inputImageTexture: 0,
		_MainTex: title,
	};
	if (profile.layout === "crash") {
		inputs.u_MattingLineBlurTex = 0;
		inputs.u_MattingLineOriTex = 0;
		inputs.u_TrailTex = 0;
	}
	graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs,
		uniforms: {
			brightness: 1,
			u_Intensity: 1,
			scale: 1,
			shakeUV: [0, 0],
			u_SoulOutScale: 1.5,
			u_SoulOutMix: 0.41,
			u_UseSoulOut: 0,
			u_colorFlag: 0,
			u_ScreenParams: screenParams({ width, height }),
			u_shakeScale: 1,
			u_colorfulTimer: 1,
			u_appearuvx: 0,
			u_appearuvy: 0,
			u_BloomIntensity: 0,
			u_BloomIntensity1: 0,
			u_BloomState: 0,
			u_TrailState: 0,
		},
	});
	return {
		...graph,
		indices: motion.indices,
		update({ seconds }: { seconds: number }) {
			motion.update({ seconds, pose: readPose?.() ?? null });
		},
	};
}
