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
function sprite({
	bytes,
	fill,
	over,
}: {
	bytes: Buffer;
	fill: boolean;
	over: boolean;
}) {
	const source = fragment({ bytes, replace: { cok: "qExtra.x" } })
		.replace("void main", "void shade")
		.replace(
			"#define uv0 vUv",
			fill ? "#define uv0 vec2(vUv.x,1.-vUv.y)" : "vec2 uv0;"
		);
	return (
		source +
		`
 ${over ? "uniform sampler2D previous;" : ""}
 void main(){
  vec4 bg=${over ? "texture(previous,vUv)" : "vec4(0.)"};
  pixel=bg;
  if(qClock.z<=0.)return;
  ${
		fill
			? ""
			: `
  uv0=(vUv-qClock.xy)/qClock.zw+.5;
  uv0.y=1.-uv0.y;
  if(any(lessThan(uv0,vec2(0.)))||any(greaterThan(uv0,vec2(1.))))return;`
	}
  shade();
  ${over ? "pixel+=bg*(1.-pixel.a);" : ""}
 }`
	);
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
		const inputs: Record<string, number> = {
			_MainTex: (profile.requiresMatte ? -2 : -1) - index,
		};
		if (index) inputs.previous = light;
		if (fill) inputs.u_MattingMaskTex = -1;
		if (layout === "bubbles-left" || layout === "bubbles-right")
			inputs.mattingTexture = -1;
		light = g.stage({
			source: sprite({
				bytes: shaders[index === 1 ? 1 : 0],
				fill,
				over: index > 0,
			}),
			inputs,
			uniforms: {
				_alpha: 1,
				_Atlas_InnerTex_ST: [1, 1, 0, 0],
				u_mattingState: 0,
				u_useMattingState: 0,
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
				fullBlendTexSize: [360, 640],
			},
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
