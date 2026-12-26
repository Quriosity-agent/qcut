import { bodySprite } from "./body-sprite.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { triggerMotion, type Trigger } from "./body-trigger-motion.js";
import type { BodyPose } from "./effect-pose.js";

interface Options {
	profile: Trigger;
	shaders: readonly Buffer[];
	width: number;
	height: number;
	readPose?: () => BodyPose | null;
	values: readonly (number | undefined)[];
}
export function bodyTriggerGraph({
	profile,
	shaders,
	width,
	height,
	values,
	readPose,
}: Options) {
	const g = layerGraph({ width, height });
	const motion = triggerMotion({ profile, aspect: height / width, values });
	const { layout } = profile;
	const burst = layout === "burst";
	let light = 0;
	for (const index of profile.streams.keys()) {
		const fill = layout === "shock" || (burst && index === 1);
		const mask = fill
			? "background"
			: layout === "bubbles-right" || layout === "bubbles-left"
				? "behind"
				: "none";
		light = bodySprite({
			graph: g,
			width,
			height,
			bytes: shaders[index === 1 ? 1 : 0],
			texture: (profile.requiresMatte ? -2 : -1) - index,
			previous: light,
			mask,
			clock: () => motion.transform({ index }),
		});
	}
	const blend = fragment({
		bytes: shaders[burst ? 2 : 1],
		replace: { u_shakeScale: "qClock.x" },
	}).replace(
		/uniform\s+int\s+u_Use_Shake\s*;/,
		"\n#define u_Use_Shake int(qClock.y)\n"
	);
	g.stage({
		source: blend,
		inputs: { inputImageTexture: 0, _MainTex: light },
		uniforms: { brightness: 1, u_Intensity: 1, scale: 1, shakeUV: [0, 0] },
		clock: motion.mix,
	});
	return {
		...g,
		indices: motion.indices,
		update({ seconds }: { seconds: number }) {
			motion.update({ seconds, pose: readPose?.() ?? null });
		},
	};
}
