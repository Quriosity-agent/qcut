import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";
import { gaussianPass } from "./layer-blur.js";
import { channelGlow } from "./layer-kinetic-glow.js";
import type { KineticPlan } from "./layer-kinetic.js";
import type { FrameTime } from "./layer-composition.js";

export function prismBounce(plan: KineticPlan) {
	const {
		graph,
		width,
		height,
		values: [speed, intensity, blur, light, distortion],
		animation,
		stages: [cloud, warp, pin, prism, x, y, ...materials],
	} = plan;
	const track = layerAnimation({ animation });
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	// The prism material uses five decimals for pi when mapping rotation to radians.
	const radians = Number(Math.PI.toFixed(5)) / 180;
	const factor = ({
		value,
		maximum = 2,
	}: {
		value?: number;
		maximum?: number;
	}) => (value === undefined ? 1 : value * maximum);
	const dx = track({ name: "LumiLayer_221-trs#position#vector" }),
		dy = track({ name: "LumiLayer_221-trs#position#vector", axis: 1 });
	const scale = track({ name: "LumiLayer_221-trs#scale#vector" });
	const rotate = track({ name: "LumiLayer_221-trs#rotation#number" });
	const moved = graph.place({
		layer: 0,
		edge: "mirror",
		pose: (f) => ({
			x: 0.5 + ((dx(f) - 540) * factor({ value: intensity })) / 1080,
			y: 0.5 - ((dy(f) - 960) * factor({ value: intensity })) / 1920,
			scale:
				1 + (scale(f) / 100 - 1) * factor({ value: intensity, maximum: 1.5 }),
			angle: rotate(f),
		}),
	});
	const evolution = track({
		name: "TurbulenceDisplacement_222-effect0#evolution#number",
	});
	const size = track({
		name: "TurbulenceDisplacement_222-effect0#size#number",
	});
	const nw = Math.max(1, Math.floor(width / 4)),
		nh = Math.max(1, Math.floor(height / 4));
	const noise = graph.stage({
		source: fragment({ bytes: cloud, replace: { u_Evolution: "qClock.x" } }),
		width: nw,
		height: nh,
		inputs: {},
		uniforms: {
			u_ScreenParams: [nw, nh, 1 + 1 / nw, 1 + 1 / nh],
			u_Offset: [0, 0],
			u_Rotate: 0,
			u_SubImpact: 0.6,
			u_SubScale: 56,
			u_SubRotate: 0,
			u_SubOffset: [0, 0],
			u_Complexity: 1,
			u_type: 0,
			u_Cycle: 300,
			u_Scale: [5.95, 5.95],
		},
		clock: (f) => [Math.abs(evolution(f)) / 90],
	});
	const warped = graph.stage({
		source: fragment({ bytes: warp, replace: { u_Contrast: "qClock.x" } }),
		inputs: { noiseTexture: noise, inputImageTexture: moved },
		uniforms: {
			u_ScreenParams: screen,
			u_Scale: [5.95, 5.95],
			u_Brightness: 0,
			u_type: 0,
			u_fix_type: 1,
			motion_tile_type: 0,
			u_Range: 0.3,
		},
		clock: (f) => [size(f) * factor({ value: distortion })],
	});
	const corner = ["rightUp", "rightDown"].flatMap((n, vertex) =>
		[0, 1].map((axis) => {
			const origin = 1 - vertex * axis;
			const value = track({
				name: "LumiCornerPin_222-effect1#" + n + "Vertex#vector",
				axis,
			});
			return (f: FrameTime) =>
				origin +
				(value(f) - origin) * factor({ value: distortion, maximum: 1.3 });
		})
	);
	const pinned = graph.stage({
		source: fragment({
			bytes: pin,
			replace: { u_upRightVertex: "qClock.xy", u_downRightVertex: "qClock.zw" },
		}),
		inputs: { u_InputTex: warped },
		uniforms: {
			u_upLeftVertex: [0, 1],
			u_downLeftVertex: [0, 0],
			u_motionTileType: 1,
		},
		clock: (f) => corner.map((q) => q(f)),
	});
	const end = track({ name: "LumiBCC_Prism_223-effect0#scaleEnd#number" });
	const angle = track({ name: "LumiBCC_Prism_223-effect0#angleEnd#number" });
	const split = graph.stage({
		source: fragment({
			bytes: prism,
			replace: { u_scaleEnd: "qClock.x", u_angleEnd: "qClock.y" },
		}),
		inputs: { u_inputTexture: pinned },
		uniforms: {
			u_ScreenParams: screen,
			u_center: [0.5, 0.5],
			u_globalTransform: factor({ value: blur }),
			u_scaleStart: 1,
			u_angleStart: 0,
			u_smoothness: 1,
			u_offsetStart: [0.5, 0.5],
			u_offsetEnd: [0.5, 0.5],
			u_colorStart: [1, 0, 0],
			u_colorMid: [0, 1, 0],
			u_colorEnd: [0, 0, 1],
			u_weight: 0,
			u_fallOff: 0,
		},
		clock: (f) => [end(f) / 100, angle(f) * radians],
	});
	const amount = track({
		name: "LumiGaussianBlur_223-effect1#intensity#number",
	});
	const blurred = gaussianPass({
		graph,
		width,
		height,
		x,
		y,
		layer: split,
		maximum: 40,
		quality: 0.5,
		strength: (f) => amount(f) * factor({ value: blur }),
	});
	const gain = track({ name: "LumiSGlow_224-effect0#brightness#number" });
	channelGlow({
		plan,
		layer: blurred,
		materials,
		brightness: (f) => gain(f) * factor({ value: light }),
	});
	return { speed, duration: 3 - 0.00001 };
}
