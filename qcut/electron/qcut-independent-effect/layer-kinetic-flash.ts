import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";
import type { FrameTime } from "./layer-composition.js";
import type { KineticPlan } from "./layer-kinetic.js";
export function stripeFlash({
	graph,
	width,
	height,
	animation,
	stages,
	values: [light = 1, blur = 1, range = 1, amplitude = 1, filter = 1, speed],
}: KineticPlan) {
	const track = layerAnimation({ animation });
	const screen = [width, height, 1 + 1 / width, 1 + 1 / height];
	const amount = track({
		name: "LumiDisplacementMap_129-effect0#verticalIntensity#number",
	});
	const intensity = track({
		name: "LumiDirectionBlur_132-effect0#intensity#number",
	});
	const brightness = track({
		name: "Exposure_Root_28-effect0#exposure#number",
	});
	const y = track({ name: "AE_Transform_142-effect0#position_y#number" });
	function composite({
		layer,
		base,
		weight = () => 100,
	}: {
		layer: number;
		base: number;
		weight?: (f: FrameTime) => number;
	}) {
		return graph.stage({
			source: fragment({
				bytes: stages[3],
				replace: { u_SourceOpacity: "qClock.x" },
			}),
			inputs: { u_SourceTexture: layer, u_BaseTexure: base },
			uniforms: { u_BlendMode: 0, u_NeedBlend: 1, u_UseSourceAlpha: 1 },
			clock: (f) => [weight(f) / 100],
		});
	}
	const moved = graph.place({
		layer: 0,
		edge: "mirror",
		pose: (f) => ({ y: 0.5 - ((y(f) - 540) * amplitude) / 1920 }),
	});
	const first = composite({ layer: moved, base: 0 });
	const vertical = graph.stage({
		source: fragment({
			bytes: stages[0],
			replace: { u_verticalIntensity: "qClock.x" },
		}),
		inputs: {
			u_InputTexture: first,
			u_horizontalImage: -1,
			u_verticalImage: -1,
		},
		uniforms: {
			u_ScreenParams: screen,
			u_horizontalFlag: 0,
			u_verticalFlag: 1,
			u_verticalType: 1,
			u_horizontalType: 0,
			u_horizontalIntensity: 0,
			u_edgeType: 1,
		},
		clock: (f) => [amount(f) * range],
	});
	const second = composite({ layer: vertical, base: first });
	const softened = graph.stage({
		source: fragment({ bytes: stages[1], replace: { u_Sample: "qClock.x" } }),
		inputs: { u_InputTexture: second },
		uniforms: {
			u_Angle: 90,
			u_Steps: 6,
			u_ExpandFlag: 0,
			u_ScreenParams: screen,
		},
		clock: (f) => [Math.floor(intensity(f) * blur)],
	});
	let layer = composite({ layer: softened, base: second });
	for (const [id, index] of [
		[23, -2],
		[29, -3],
		[43, -4],
	]) {
		const opacity = track({
			name: "AE_Transform_" + id + "-trs#opacity#number",
		});
		const mix = track({
			name: "LumiLayerBlend_" + id + "-blend#sourceOpacity#number",
		});
		const filtered = graph.stage({
			source: fragment({ bytes: stages[2] }),
			inputs: { inputImageTexture: layer, inputImageTexture2: index },
			uniforms: { uniAlpha: filter, flipY: 0 },
		});
		const top = graph.place({
			layer: filtered,
			pose: (f) => ({ opacity: opacity(f) / 100 }),
		});
		layer = composite({ layer: top, base: layer, weight: mix });
	}
	const final = graph.stage({
		source: fragment({
			bytes: stages[4],
			replace: { u_Intensity: "qClock.x" },
		}),
		inputs: { u_InputTex: layer },
		uniforms: {
			u_Offset: 0,
			u_Alpha: 1,
			u_GrayscaleCorrect: 1,
			use_linear_light: 0,
		},
		clock: (f) => [brightness(f) * light],
	});
	composite({ layer: final, base: layer });
	return { speed };
}
