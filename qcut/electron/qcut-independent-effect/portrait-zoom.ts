import { layerGraph } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";
import {
	zoomExpansion,
	zoomMotion,
	type ZoomInputs,
} from "./portrait-zoom-motion.js";

export function portraitZoomGraph(
	options: ZoomInputs & { shaders: readonly Buffer[] }
) {
	const { width, height, shaders, readFace, readPose } = options;
	if (!readFace || !readPose || shaders.length !== 12)
		throw new Error("Incomplete dual-camera resources.");
	const [
		base,
		baseVertex,
		mask,
		maskVertex,
		lens,
		lensVertex,
		bulge,
		gauss,
		radial,
		crop,
		cropVertex,
		light,
	] = shaders;
	const motion = zoomMotion(options);
	const graph = layerGraph({ width, height });
	const size = {
		width: Math.floor(width * zoomExpansion),
		height: Math.floor(height * zoomExpansion),
	};
	const screen = { u_ScreenParams: screenParams(size) };
	let current: ReturnType<typeof motion.frame>;
	const channel = ({ foreground }: { foreground: boolean }) => {
		const read = () => current.layers[Number(foreground)];
		const moved = graph.stage({
			...size,
			...pairedShaders({
				fragment: foreground ? mask : base,
				vertex: foreground ? maskVertex : baseVertex,
				replace: { u_position: "qClock.xy", u_scale: "qClock.z" },
			}),
			inputs: foreground ? { u_base: 0, u_mask: -1 } : { u_base: 0 },
			uniforms: { u_screen_size: motion.screen, u_sprite_size: motion.sprite },
			clock: () => read().transform,
		});
		const distort = ({ input }: { input: number }) =>
			graph.stage({
				...size,
				...pairedShaders({
					fragment: lens,
					vertex: lensVertex,
					replace: { u_Kj: "qClock.x" },
				}),
				inputs: { u_inputTex: input },
				uniforms: {
					u_screen: motion.screen,
					u_radius: motion.radius,
					u_center: [0.5, 0.5],
					u_inverse: 1,
					u_Ki: 0,
				},
				clock: () => read().lens,
			});
		// Metal folds the two reversed clamp bounds to one. GLSL leaves them undefined.
		const bulging = ({ input }: { input: number }) =>
			graph.stage({
				...size,
				source: fragment({
					bytes: bulge,
					replace: { bulge_height: "qClock.x" },
				})
					.replace("d = clamp(0., 1., d);", "d = 1.;")
					.replace(
						"float cone = clamp(0., 1., _taper_radius);",
						"float cone = 1.;"
					),
				inputs: { mainTex: input },
				uniforms: {
					...screen,
					pinning: 0,
					bulge_radius: [2, 2],
					bulge_center: [0, 0],
					cone_radius: foreground ? 0.001 : 0,
				},
				clock: () => read().height,
			});
		// The foreground and background evaluate the two deformations in opposite orders.
		let layer = foreground
			? bulging({ input: distort({ input: moved }) })
			: distort({ input: bulging({ input: moved }) });
		for (const angle of [0, 90]) {
			layer = graph.stage({
				...size,
				source: fragment({ bytes: gauss, replace: { u_Sample: "qClock.x" } }),
				inputs: { u_InputTex: layer },
				uniforms: { ...screen, u_Steps: 1, u_Angle: angle },
				clock: () => read().blur,
			});
		}
		return graph.stage({
			...size,
			source: fragment({
				bytes: radial,
				replace: { u_Amount: "qClock.x", u_Center: "qClock.yz" },
			}),
			inputs: { u_InputTex: layer },
			uniforms: { ...screen, u_Quality: 10.3 },
			clock: () => read().radial,
		});
	};
	const background = channel({ foreground: false });
	const foreground = channel({ foreground: true });
	const combined = graph.stage({
		...pairedShaders({ fragment: crop, vertex: cropVertex }),
		inputs: { u_srcA: background, u_srcB: foreground },
		uniforms: { u_scale: zoomExpansion },
	});
	graph.stage({
		source: fragment({ bytes: light, replace: { intensity: "qClock.x" } }),
		inputs: {
			inputImageTexture: combined,
			inputImageTexture2: -2,
			inputImageTexture3: -3,
		},
		uniforms: {},
		clock: () => current.light,
	});
	compositeLastLayer({ graph });
	return {
		...graph,
		update: ({ seconds }: { seconds: number }) => {
			current = motion.frame({ seconds });
		},
		indices: () => [],
	};
}
