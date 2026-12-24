import { channelGlow } from "./layer-kinetic-glow.js";
import { fragment } from "./seek-graph.js";
import { layerAnimation } from "./layer-animation.js";
import { layerShader, type FrameTime } from "./layer-composition.js";
import type { KineticPlan } from "./layer-kinetic.js";

export function spinSource({
	bytes,
	identityInput,
}: {
	bytes: Buffer;
	identityInput?: "inputImageTexture" | "u_inputImageTexture";
}) {
	const idle = identityInput
		? `
 if(qClock==vec4(0.,0.,1.,0.)&&qExtra==qClock){
 pixel=texture(${identityInput},vUv);
 return;
 }`
		: "";
	return fragment({ bytes })
		.replaceAll(/u_rotationFloatVector\[([0-5])\]/g, "angle($1.)")
		.replaceAll(/u_positionVec2Vector\[([0-5])\]/g, "pose($1.).xy")
		.replaceAll(/u_scaleVec2Vector\[([0-5])\]/g, "pose($1.).zz")
		.replaceAll(/u_pivotVec2Vector\[([0-5])\]/g, "vec2(0.)")
		.replace(
			/void main\(\)\s*\{/,
			`
 float fraction(float i){return (i/5.);}
 vec4 pose(float i){return mix(qExtra,qClock,fraction(i));}
 float angle(float i){return pose(i).w;}
 void main(){${idle}`
		);
}
export function kineticSpin(plan: KineticPlan) {
	const {
		graph,
		width,
		height,
		animation,
		values: [speed = 0.7, intensity = 0.7],
		stages: [radial, motion, tone, blend, ...materials],
	} = plan;
	const elapsed = ({ seconds, duration }: FrameTime) =>
		((Math.round(seconds * 1e6) / Math.max(3e6, Math.round(duration * 1e6))) *
			2.8666 *
			speed) /
		0.7;
	const track = layerAnimation({ animation });
	const curve = ({ name, axis = 0 }: { name: string; axis?: number }) => {
		const channel = track({ name, axis });
		return (f: FrameTime) => channel({ time: elapsed(f) });
	};
	const strength = curve({ name: "LuaRadialBlur_633-effect0#amount#number" });
	const shutter = curve({
		name: "lumi_motion_blur_2d_633-effect1#vIntensity#number",
	});
	const samples = ["", "ae_pre_"].map((prefix) => {
		const base = "lumi_motion_blur_2d_633-effect1#" + prefix;
		const angle = curve({ name: base + "rotate#number" });
		const x = curve({ name: base + "position#vector" });
		const y = curve({ name: base + "position#vector", axis: 1 });
		const sx = curve({ name: base + "scale_x#number" });

		return {
			pose: (f: FrameTime) => [
				((x(f) - 0.5) * intensity) / 0.7,
				((y(f) - 0.5) * intensity) / 0.7,
				sx(f),
				angle(f),
			],
		};
	});
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const blurred = graph.stage({
		source: fragment({ bytes: radial, replace: { u_intensity: "qClock.x" } }),
		inputs: { u_inputTexture: 0 },
		uniforms: {
			u_ScreenParams: screen,
			u_inverseGammaCorrection: 1,
			u_gamma: 2.2,
			u_center: [0.5, 0.5],
			u_quality: 10,
			u_blurType: 3,
			u_normalizationSample: 50,
			u_sampleScale: 15,
			u_sampleBias: 20,
			u_dither: 0,
			u_weightDecay: 1,
			u_borderType: 1,
			u_blurAlpha: 1,
		},
		clock: (f) => [strength(f) / 200],
	});
	const moved = graph.stage({
		source: spinSource({ bytes: motion }),
		inputs: { u_inputImageTexture: blurred },
		uniforms: {
			u_ScreenParams: screen,
			u_minSamples: 10,
			u_maxSamples: 18,
			u_dither: 1,
			u_mirrorEdge: 1,
		},
		clock: (f) => {
			// Both scale axes share the same curve. Store the shutter endpoints and interpolate six taps in the shader.
			const [current, previous] = samples.map((x) => x.pose(f));
			const out = current.map((v, i) => v + (v - previous[i]) * shutter(f));
			return [...out, ...current];
		},
	});
	const alpha = curve({ name: "LumiTritone_635-effect0#oriAlpha#number" });
	const opacity = curve({ name: "AE_Transform_635-trs#opacity#number" });
	const shadow = graph.stage({
		source: fragment({ bytes: tone, replace: { u_oriAlpha: "qClock.x" } }),
		inputs: { u_InputTexture: moved },
		uniforms: {
			u_middleColor: [0.0569101, 0.0320821, 0.00449547, 1],
			u_shadowColor: [0, 0, 0, 1],
			u_highlightColor: [1, 1, 1, 1],
		},
		clock: (f) => [alpha(f)],
	});
	const top = graph.place({
		layer: shadow,
		pose: (f) => ({ opacity: opacity(f) / 100 }),
	});
	const toned = graph.stage({
		source: fragment({ bytes: blend }),
		inputs: { u_SourceTexture: top, u_BaseTexure: moved },
		uniforms: { u_layerType: 1, u_BlendMode: 18, u_NeedBlend: 1 },
	});
	const brightness = curve({ name: "S_Glow_637-effect0#brightness#number" });
	const glow = channelGlow({
		plan,
		layer: toned,
		materials,
		brightness,
		screenMode: true,
	});
	graph.stage({
		source: layerShader({
			body: `uniform sampler2D original,moved,toned,glow;
 void main(){float t=qClock.x;
 if(t<.166667||t>3.13333)pixel=texture(original,vUv);
 else if(t>=1.9&&t<=2.66667)pixel=texture(glow,vUv);
 else if(t>=1.33333&&t<=2.53333)pixel=texture(toned,vUv);
 else pixel=texture(moved,vUv);
 }`,
		}),
		inputs: { original: 0, moved, toned, glow },
		uniforms: {},
		clock: (f) => [elapsed(f)],
	});
	return {};
}
