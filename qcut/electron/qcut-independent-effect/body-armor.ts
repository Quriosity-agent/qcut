import { bodyFacePlane } from "./body-face-plane.js";
import { bodySprite } from "./body-sprite.js";
import { armorMotion, type Armor } from "./body-armor-motion.js";
import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function armorGraph({
	profile,
	width,
	height,
	values,
	readPose,
	readFace,
	shaders,
}: {
	profile: Armor;
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	readPose?: () => BodyPose | null;
	readFace?: () => FacePropSample | null;
}) {
	if (!readPose || !readFace)
		throw new Error("The shoulder and face captures are both required.");
	const graph = layerGraph({ width, height });
	const motion = armorMotion({ profile, aspect: height / width, values });
	let light = bodyFacePlane({
		graph,
		width,
		height,
		bytes: shaders[3],
		readFace,
		visible: () => motion.visible({ index: 0 }),
		texture: -2,
		behind: true,
		placement: { offset: [0.142934, 1, 1], scale: [11, 9.46] },
	});
	for (const index of [4, 3, 1, 2]) {
		const back = index === 2;
		light = bodySprite({
			graph,
			width,
			height,
			bytes: shaders[back ? 0 : index === 1 ? 4 : 2],
			texture: -2 - Math.min(index, 3),
			previous: light,
			mask: back ? "background" : "none",
			basis: index === 4 ? [-1, 0, 0, -1] : undefined,
			clock: () => motion.transform({ index }),
		});
	}
	graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { inputImageTexture: 0, _MainTex: light },
		uniforms: {
			brightness: 1,
			u_Intensity: 1,
			scale: 1,
			shakeUV: [0, 0],
			u_SoulOutScale: 1.5,
			u_SoulOutMix: 0.41,
			u_UseSoulOut: 0,
			u_colorFlag: 0,
		},
	});
	return {
		...graph,
		indices: motion.indices,
		update({ seconds }: { seconds: number }) {
			motion.update({ seconds, pose: readPose() });
		},
	};
}
