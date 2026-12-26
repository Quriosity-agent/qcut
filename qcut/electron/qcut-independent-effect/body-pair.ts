import { dancerMotion, orbitMotion, type Pair } from "./body-pair-motion.js";
import { bodySprite } from "./body-sprite.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { BodyPose } from "./effect-pose.js";
interface Options {
	profile: Pair;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	readPose?: () => BodyPose | null;
}
export function bodyPairGraph({
	profile,
	width,
	height,
	readPose,
	shaders,
	values,
}: Options) {
	if (!readPose) throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const orbit = profile.layout === "orbit";
	const motion = orbit
		? orbitMotion({ profile, values, width, height })
		: dancerMotion({ profile, values, width, height });
	let light = 0;
	for (const index of profile.streams.keys()) {
		light = bodySprite({
			graph,
			width,
			height,
			bytes: shaders[0],
			texture: (profile.requiresMatte ? -2 : -1) - index,
			previous: light,
			mask: orbit ? "behind" : "none",
			maskTexture: "u_Matting",
			basis: orbit ? profile.rings[index].basis : undefined,
			clock: () => motion.transform({ index }),
		});
	}
	if (orbit) {
		graph.stage({
			source: fragment({ bytes: shaders[1] }),
			inputs: { inputImageTexture: 0, _MainTex: light },
			uniforms: {
				brightness: 1,
				u_Intensity: 1,
				scale: 1,
				u_SoulOutScale: 1.5,
				u_SoulOutMix: 0.41,
			},
			clock: motion.mix,
		});
	} else {
		graph.stage({
			source: fragment({
				bytes: shaders[1],
				replace: { stron: "qClock.y", uScale: "qClock.x" },
			}),
			inputs: { u_InputTex: light, u_SrcTex: 0 },
			uniforms: { uniAlpha: 1 },
			clock: motion.mix,
		});
	}
	return {
		...graph,
		indices: motion.indices,
		update({ seconds }: { seconds: number }) {
			motion.update({ seconds, pose: readPose() });
		},
	};
}
