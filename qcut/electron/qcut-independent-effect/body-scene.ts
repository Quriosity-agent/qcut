import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { bodySprite } from "./body-sprite.js";
import { bodySceneMotion, type BodyScene } from "./body-scene-motion.js";
import type { BodyPose } from "./effect-pose.js";
interface Options {
	profile: BodyScene;
	shaders: readonly Buffer[];
	width: number;
	height: number;
	frameRate: number;
	readPose?: () => BodyPose | null;
	values: readonly (number | undefined)[];
}
export function bodySceneGraph({
	profile,
	width,
	height,
	shaders,
	readPose,
	values,
	frameRate,
}: Options) {
	if (!readPose) throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const motion = bodySceneMotion({
		profile,
		values,
		aspect: height / width,
		frameRate,
	});
	const light = bodySprite({
		graph,
		width,
		height,
		bytes: shaders[0],
		texture: -2,
		previous: 0,
		mask: "behind",
		maskTexture: profile.layout === "spark" ? "u_Matting" : "mattingTexture",
		straight: profile.layout === "panel",
		clock: motion.transform,
	});
	const source = fragment({
		bytes: shaders[1],
		replace: { u_colorfulTimer: "qClock.x" },
	}).replace(
		/uniform\s+int\s+u_useColorful\s*;/,
		"\n#define u_useColorful int(qClock.y)\n"
	);
	graph.stage({
		source,
		inputs: { inputImageTexture: 0, _MainTex: light },
		uniforms: {
			brightness: 1,
			u_Intensity: 1,
			scale: 1,
			shakeUV: [0, 0],
			u_shakeScale: 1,
		},
		clock: motion.mix,
	});
	return {
		...graph,
		indices: motion.indices,
		update({ seconds }: { seconds: number }) {
			motion.update({ seconds, pose: readPose() });
		},
	};
}
