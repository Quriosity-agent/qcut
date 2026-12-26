import type { BodyPose } from "./effect-pose.js";
import { bodyFacePlane } from "./body-face-plane.js";
import { bodySprite } from "./body-sprite.js";
import { waveMotion, type Wave } from "./body-wave-motion.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface Options {
	profile: Wave;
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	readPose?: () => BodyPose | null;
	readFace?: () => FacePropSample | null;
}

export function bodyWaveGraph({
	profile,
	width,
	height,
	frameRate,
	shaders,
	values,
	readFace,
	readPose,
}: Options) {
	if (!readPose) throw new Error("Missing skeleton worker.");
	const graph = layerGraph({ width, height });
	const motion = waveMotion({ profile, frameRate, values, width, height });
	const dream = profile.layout === "dream";
	const wave = graph.stage({
		source: fragment({
			bytes: shaders[2],
			replace: {
				time: "qClock.x",
				u_Intensity: "(qClock.x<0.?0.:qExtra.y)",
				u_LeftHandPos: "qClock.yz",
				u_RightHandPos: "vec2(qClock.w,qExtra.x)",
			},
		}),
		inputs: { u_InputTex: 0 },
		uniforms: {
			u_ScreenParams: [width, height],
			u_Width: dream ? 12.5 : 10,
			u_Range: dream ? 3 : 1.6,
			u_Speed: dream ? 5 : 8,
			u_Region: dream ? 0.8 : 1.3,
		},
		clock: motion.wave,
	});
	if (dream) {
		if (!readFace) throw new Error("Missing camera worker.");
		const eyes = bodyFacePlane({
			graph,
			width,
			height,
			bytes: shaders[0],
			readFace,
			visible: () => motion.visible({ index: 1 }),
			texture: -2,
			placement: { offset: [0.1, 0.5, 0], scale: [7, 7] },
		});
		let light = eyes;
		for (const index of [0, 1]) {
			light = bodySprite({
				graph,
				width,
				height,
				bytes: shaders[0],
				texture: -1,
				previous: light,
				mask: "none",
				clock: () => motion.hand({ index }),
			});
		}
		graph.stage({
			source: fragment({ bytes: shaders[1] }),
			inputs: { inputImageTexture: wave, u_shineTex: light },
			uniforms: { stron: motion.hue },
		});
	} else {
		const uniforms = {
			stron: motion.hue,
			fullBlendTexSize: [720, 1280],
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
		};
		const back = graph.stage({
			source: fragment({
				bytes: shaders[1],
				replace: {
					alphaFactor: "qClock.x",
					u_MattingIntensity: "qClock.y",
					u_RangeIn: "qClock.z",
					u_RangeOut: "qClock.w",
					u_Center: "qExtra.xy",
				},
			}),
			inputs: { inputImageTexture: wave, _MainTex: -3, u_MattingMaskTex: -1 },
			uniforms: {
				...uniforms,
				u_Smooth: 0.1,
				u_Color: [0.792, 0.988, 0.891, 1],
			},
			clock: motion.background,
		});
		graph.stage({
			source: fragment({
				bytes: shaders[0],
				replace: { alphaFactor: "qClock.x" },
			}),
			inputs: { _MainTex: -2, u_shineTex: back },
			uniforms,
			clock: () => [Number(motion.visible({ index: 0 }))],
		});
	}
	return {
		...graph,
		indices: motion.indices,
		update: ({ seconds }: { seconds: number }) =>
			motion.update({ seconds, pose: readPose() }),
	};
}
