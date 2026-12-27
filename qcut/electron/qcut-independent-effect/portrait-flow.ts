import { adjustCameraGlow } from "./camera-adjust-glow.js";
import { layerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { flowMotion, type FlowSettings } from "./portrait-flow-motion.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";

export function flowGraph({
	width,
	height,
	frameRate,
	values,
	script,
	readMask,
	shaders,
}: FlowSettings & { shaders: readonly Buffer[] }) {
	const graph = layerGraph({ width, height });
	const state = flowMotion({ frameRate, values, script, readMask });
	const [color, scratch, encode, vectorX, vectorY, direction, lens, warp] =
		shaders;
	const [softX, softY, mix, zoom] = shaders.slice(14);
	const [, , , hue = 0] = values;
	const half = {
		width: Math.max(1, Math.floor(width / 2)),
		height: Math.max(1, Math.floor(height / 2)),
	};
	const u_ScreenParams = screenParams(half);
	const full = screenParams({ width, height });
	function soften({
		layer,
		kernel,
		amount,
	}: {
		layer: number;
		kernel: Buffer[];
		amount: number;
	}) {
		let input = layer;
		for (const [axis, bytes] of kernel.entries()) {
			input = graph.stage({
				...half,
				source: fragment({ bytes }),
				inputs: { u_InputTex: input },
				uniforms: {
					u_Angle: axis * 90,
					u_Steps: 1,
					u_Strength: amount,
					u_ScreenParams,
				},
			});
		}
		return input;
	}
	function light({ second }: { second: boolean }) {
		const colored = graph.stage({
			...half,
			source: fragment({ bytes: color }),
			inputs: { u_InputTex: 0, u_AddTex: 0, u_BgMaskTex: -1 },
			uniforms: { u_Offset: hue, u_MixAlpha: 0.37, u_NeedAdd: Number(second) },
		});
		const rays = graph.stage({
			...half,
			source: fragment({ bytes: scratch, replace: { u_Amount: "qClock.x" } }),
			inputs: { u_InputTex: colored },
			uniforms: { u_ScreenParams, u_Quality: 70, u_Center: [0.5, 0.5] },
			clock: (f) => [second ? state(f).radial : state(f).trailing],
		});
		const gray = graph.stage({
			...half,
			source: fragment({ bytes: encode }),
			inputs: { u_MaskTex: rays },
			uniforms: { u_Property: 3 },
		});
		const gradient = soften({
			layer: gray,
			kernel: [vectorX, vectorY],
			amount: 16,
		});
		const strands = graph.stage({
			...half,
			source: fragment({ bytes: direction }),
			inputs: { u_InputTex: rays, u_MaskTex: gradient },
			uniforms: {
				u_ScreenParams,
				u_Amount: 1,
				u_RidgeSmoothness: 0.001,
				u_AngleOffset: 21,
			},
		});
		const stretched = graph.stage({
			source: fragment({
				bytes: lens,
				replace: {
					u_Center: "qClock.xy",
					u_Radius: "qClock.z",
					u_Convergence: "qClock.w",
				},
			}),
			inputs: { u_InputTex: strands },
			uniforms: {
				u_ScreenParams: full,
				u_Theta: second ? 0 : (194 * Math.PI) / 180,
			},
			clock: (f) => state(f).lens,
		});
		const displaced = graph.stage({
			...half,
			source: roundLattice({
				source: fragment({
					bytes: warp,
					replace: { u_Evolution: "qClock.x", u_Contrast: "qClock.y" },
				}),
			}),
			inputs: { inputImageTexture: stretched },
			uniforms: {
				...turbulenceUniforms({ scale: 2, tile: 0 }),
				u_ScreenParams,
				u_Cycle: 59,
				u_Complexity: 1.1,
				u_RepeTileExpand: [1.2, 1.1],
			},
			clock: (f) => (second ? state(f).secondary : state(f).warp),
		});
		const glow = splitChannelGlow({
			plan: { graph, ...half },
			layer: displaced,
			materials: shaders.slice(8, 14),
			size: {
				width: 360,
				height: Math.max(1, Math.floor((360 * height) / width)),
			},
			outputSize: half,
			threshold: second ? 0.25 : 0.3,
			spread: 0.1,
			channels: [1.15, 1.38, 1.61],
			verticalChannels: [1, 1.2, 1.4],
			mirror: true,
			color: [1, 1, 0.99999],
			// The package's texture event precedes initialization of both glow controllers.
			brightness: () => 4.2,
		});
		return soften({ layer: glow, kernel: [softX, softY], amount: 10 });
	}
	const front = graph.during({
		visible: (f) => state(f).opacity[0] > 0.001,
		render: () => light({ second: false }),
	});
	const back = light({ second: true });
	const composite = graph.stage({
		source: fragment({
			bytes: mix,
			replace: { u_LiquidAlpha1: "qClock.x", u_LiquidAlpha2: "qClock.y" },
		}),
		inputs: {
			u_InputTex: 0,
			u_MaskTex: -1,
			u_LiquidTex1: front,
			u_LiquidTex2: back,
		},
		uniforms: { u_ScreenParams: full },
		clock: (f) => state(f).opacity,
	});
	const layer = graph.stage({
		source: fragment({
			bytes: zoom,
			replace: { u_Amount: "qClock.x", u_Center: "qClock.yz" },
		}),
		inputs: { u_InputTex: composite },
		uniforms: { u_Quality: 10, u_ScreenParams: full },
		clock: (f) => [state(f).zoom, ...state(f).center],
	});
	adjustCameraGlow({
		graph,
		width,
		height,
		layer,
		materials: shaders.slice(18),
		radius: 50.11,
		fullResolutionMask: true,
		highlight: [1, 1, 1],
		shadow: [0, 0, 0],
		threshold: (f) => state(f).threshold,
		brightness: (f) => state(f).power,
	});
	return graph;
}
