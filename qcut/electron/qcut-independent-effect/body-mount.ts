import { armorGraph } from "./body-armor.js";
import { bodyFacePlane } from "./body-face-plane.js";
import { bodySprite } from "./body-sprite.js";
import { mountMotion, type Mount } from "./body-mount-motion.js";
import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

function ringBasis({
	x,
	y,
	z,
	w,
}: {
	x: number;
	y: number;
	z: number;
	w: number;
}) {
	return [
		1 - 2 * (y * y + z * z),
		2 * (x * y + w * z),
		2 * (x * y - w * z),
		1 - 2 * (x * x + z * z),
	] as const;
}

const stackBasis = ringBasis({
	x: 0.06207415,
	y: 0.80570108,
	z: -0.58467972,
	w: 0.071709096,
});
const haloBasis = ringBasis({
	x: -0.04656281,
	y: 0.86716741,
	z: -0.482945889,
	w: -0.1123204,
});

export function bodyMountGraph({
	profile,
	frameRate,
	width,
	height,
	readPose,
	readFace,
	shaders,
	values,
}: {
	profile: Mount;
	frameRate: number;
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
	readPose?: () => BodyPose | null;
	readFace?: () => FacePropSample | null;
}) {
	if (profile.layout === "arrows")
		return armorGraph({
			profile,
			width,
			height,
			readFace,
			readPose,
			values,
			shaders,
		});
	if (profile.needsPose && !readPose)
		throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const motion = mountMotion({ profile, frameRate, width, height, values });
	const { layout } = profile;
	const stack = layout === "stack";
	const halo = layout === "halo";
	const cyber = layout === "cyber";
	const star = layout === "star";
	let light = 0;
	if (profile.needsFace) {
		if (!readFace) throw new Error("Missing camera worker.");
		const index = star ? 1 : 0;
		const options = {
			graph,
			width,
			height,
			readFace,
			texture: -2 - index,
			visible: () => motion.visible({ index }),
			hue: motion.hue,
		};
		light =
			layout === "hat"
				? bodyFacePlane({
						...options,
						bytes: shaders[0],
						placement: {
							offset: [-2.1, -10.5, 0],
							scale: [19, 24.3070393],
							space: "camera",
						},
						matte: motion.occluded,
						rest: [1.05585396, 9.19682026, -39.5638733],
					})
				: bodyFacePlane({
						...options,
						bytes: shaders[star ? 1 : 2],

						placement: star
							? { offset: [0, 4, 0], scale: [8.2, 8.2] }
							: { offset: [-0.133, 0.3, 0], scale: [3, 3] },
					});
	}
	const layers = stack
		? [4, 3, 2, 1, 0]
		: cyber
			? [1, 0]
			: halo
				? [1]
				: star
					? [0]
					: [];
	for (const index of layers) {
		const back = star || (cyber && index === 1);
		light = bodySprite({
			graph,
			width,
			height,
			bytes: shaders[back ? 2 : 0],
			texture: -2 - index,
			previous: light,
			mask: cyber && index === 0 ? "none" : "behind",
			maskTexture: back ? "mattingTexture" : "u_Matting",
			straight: cyber && back,
			basis: stack ? stackBasis : halo ? haloBasis : undefined,
			clock: () => motion.transform({ index }),
		});
	}
	const inputs: Record<string, number> = {
		inputImageTexture: 0,
		_MainTex: light,
	};
	if (!stack && !cyber) {
		inputs.u_MattingLineBlurTex = 0;
		inputs.u_MattingLineOriTex = 0;
		inputs.u_TrailTex = 0;
	}
	graph.stage({
		source: fragment({ bytes: shaders[star ? 3 : 1] }),
		inputs,
		uniforms: {
			brightness: 1,
			u_Intensity: 1,
			scale: 1,
			shakeUV: [0, 0],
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
