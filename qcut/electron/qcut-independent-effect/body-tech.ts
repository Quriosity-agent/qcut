import { layerGraph, type LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { bodySprite } from "./body-sprite.js";
import { techMotion, type TechProfile } from "./body-tech-motion.js";
import type { BodyPose } from "./effect-pose.js";

interface Options {
	profile: TechProfile;
	shaders: readonly Buffer[];
	width: number;
	height: number;
	readPose?: () => BodyPose | null;
	values: readonly (number | undefined)[];
}
function glitchPasses({
	graph,
	shaders,
	motion,
}: {
	graph: LayerGraph;
	shaders: readonly Buffer[];
	motion: ReturnType<typeof techMotion>;
}) {
	return graph.during({
		visible: motion.glitch,
		render: () => {
			const source = ({ index }: { index: number }) =>
				fragment({ bytes: shaders[index], replace: { u_Time: "qClock.x" } });
			const stripes = graph.stage({
				source: source({ index: 2 }),
				inputs: { inputImageTexture: 0, inputImageTexture2: -1 },
				uniforms: {},
				clock: motion.glitchTime,
			});
			return graph.stage({
				source: source({ index: 3 }),
				inputs: { inputImageTexture: stripes, inputImageTexture3: -1 },
				uniforms: {
					u_HueIntensity: 0.802,
					u_SaturationIntensity: 0.725,
					u_OpacityIntensity: 0.451,
				},
				clock: motion.glitchTime,
			});
		},
	});
}
function composite({ bytes, pulse }: { bytes: Buffer; pulse: boolean }) {
	const source = fragment({ bytes, replace: { u_WaveTime: "qClock.x" } });
	if (pulse)
		return source.replace(
			/uniform\s+int\s+u_Use_Wave\s*;/,
			"\n#define u_Use_Wave int(qClock.y)\n"
		);
	return source
		.replace(/texture2D\(inputImageTexture,\s*/g, "readScene(")
		.replace(
			"void main",
			`
 uniform sampler2D glitch;
 vec4 readScene(vec2 uv){
  if(qClock.z>0.)return texture(glitch,uv);
  return texture(inputImageTexture,uv);
 }
 void main`
		);
}
export function bodyTechGraph({
	profile,
	shaders,
	width,
	height,
	values,
	readPose,
}: Options) {
	const graph = layerGraph({ width, height });
	const { layout } = profile;
	const pulse = layout === "pulse";
	const ring = layout === "ring";
	const motion = techMotion({ profile, values, aspect: height / width });
	let light = 0;
	for (const index of profile.streams.keys()) {
		const mask =
			ring && index === 0
				? "foreground"
				: ring || index === 0
					? "behind"
					: "none";
		light = bodySprite({
			graph,
			width,
			height,
			bytes: shaders[index],
			texture: -2 - index,
			previous: light,
			mask,
			straight: mask === "behind",
			clock: () => motion.transform({ index }),
		});
	}
	const inputs: Record<string, number> = {
		inputImageTexture: 0,
		_MainTex: light,
	};
	if (!pulse) inputs.glitch = glitchPasses({ graph, shaders, motion });
	graph.stage({
		source: composite({ bytes: shaders[pulse ? 1 : 4], pulse }),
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
			u_WaveWidth: 8.3333,
			u_WaveRange: 1.6,
			u_WaveSpeed: 4,
			u_WaveIntensity: 0.25,
			u_WaveRegion: 1.3,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
		},
		clock: motion.mix,
	});
	return {
		...graph,
		indices: motion.indices,
		update({ seconds }: { seconds: number }) {
			motion.update({ seconds, pose: readPose?.() ?? null });
		},
	};
}
