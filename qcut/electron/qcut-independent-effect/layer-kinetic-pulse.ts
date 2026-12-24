import { layerAnimation } from "./layer-animation.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment } from "./seek-graph.js";
import { channelGlow } from "./layer-kinetic-glow.js";
import type { KineticPlan } from "./layer-kinetic.js";

function pulseMesh() {
	const n = 32;
	const points = Buffer.alloc(n * n * 16);
	const indices = Buffer.alloc((n - 1) * (n - 1) * 12);
	let at = 0;
	for (let i = 0; i < n; i++)
		for (let j = 0; j < n; j++) {
			const index = i * n + j;
			const x = j / (n - 1),
				y = i / (n - 1);
			points.writeFloatLE(x * 2 - 1, index * 16);
			points.writeFloatLE(y * 2 - 1, index * 16 + 4);
			points.writeFloatLE(x, index * 16 + 8);
			points.writeFloatLE(y, index * 16 + 12);
			if (i < n - 1 && j < n - 1)
				for (const d of [0, 1, n, 1, n + 1, n]) {
					indices.writeUInt16LE(index + d, at);
					at += 2;
				}
		}
	return { points, indices };
}
export function flarePulse(plan: KineticPlan) {
	const {
		graph,
		width,
		height,
		animation,
		values: [light, soft, blur, amplitude = 0, speed],
		stages,
	} = plan;
	const track = layerAnimation({ animation });
	const x = track({ name: "AE_Transform_92-trs#p0_position#vector" });
	const y = track({ name: "AE_Transform_92-trs#p0_position#vector", axis: 1 });
	const moved = graph.place({
		layer: 0,
		edge: "mirror",
		pose: (f) => ({
			x: x(f) / 1080,
			y: 1 - y(f) / 1920,
			scaleX: 1078 / 1080,
			scaleY: 1918 / 1920,
		}),
	});
	const names = ["LeftBottom", "LeftTop", "RightBottom", "RightTop"];
	const tangent = names.map((n) =>
		track({
			name: "lumi_bezier_deformation_93-effect0#" + n + "Tangent#vector",
		})
	);
	const shaders = pairedShaders({
		fragment: stages[8],
		vertex: stages[9],
		mesh: true,
		replace: {
			u_LeftBottomTangent: "vec2(qClock.x,1./3.)",
			u_LeftTopTangent: "vec2(qClock.y,2./3.)",
			u_RightBottomTangent: "vec2(qClock.z,1./3.)",
			u_RightTopTangent: "vec2(qClock.w,2./3.)",
		},
	});
	const bent = graph.stage({
		...shaders,
		geometry: pulseMesh(),
		inputs: { u_InputTex: moved },
		uniforms: {
			u_HorizontalStretchIntensity: amplitude,
			u_expandSize: 2,
			u_LeftBottomVertex: [0, 0],
			u_BottomLeftTangent: [0.333, 0],
			u_BottomRightTangent: [0.667, 0],
			u_BottomRightVertex: [1, 0],
			u_TopLeftVertex: [0, 1],
			u_TopLeftTangent: [0.333, 1],
			u_TopRightTangent: [0.667, 1],
			u_RightTopVertex: [1, 1],
		},
		clock: (f) => tangent.map((q) => q(f)),
	});
	const samples = track({
		name: "LumiDirectionBlur_94-effect0#intensity#number",
	});
	const blurred = graph.stage({
		source: fragment({ bytes: stages[0], replace: { u_Sample: "qClock.x" } }),
		inputs: { u_InputTexture: bent },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_Angle: 0,
			u_Steps: 4,
			u_ExpandFlag: 0,
			u_mirrorEdge: 0,
		},
		clock: (f) => [
			Math.floor(samples(f) * (blur === undefined ? 1 : blur * 2)),
		],
	});
	const materials = stages.slice(2, 8);
	const lit = channelGlow({
		plan,
		layer: blurred,
		materials,
		brightness: () => 1,
	});
	const exposure = track({ name: "LuaExposure_95-effect1#exposure#number" });
	const flashed = graph.stage({
		source: fragment({
			bytes: stages[1],
			replace: {
				u_redExposure: "qClock.x",
				u_greenExposure: "qClock.x",
				u_blueExposure: "qClock.x",
			},
		}),
		inputs: { u_inputTexture: lit },
		uniforms: {
			u_redOffset: 0,
			u_greenOffset: 0,
			u_blueOffset: 0,
			u_redGrayscaleCorrection: 1,
			u_greenGrayscaleCorrection: 1,
			u_blueGrayscaleCorrection: 1,
			u_gamma: 2.2,
			u_noUseLinearLight: 0,
		},
		clock: (f) => [exposure(f) * (soft === undefined ? 1 : soft * 3)],
	});
	const gain = track({ name: "S_Glow_96-effect0#brightness#number" });
	channelGlow({
		plan,
		layer: flashed,
		materials,
		brightness: (f) => gain(f) * (light === undefined ? 1 : 3 * light),
	});
	return { speed, duration: 2 };
}
