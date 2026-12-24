import { temperatureMatrix } from "./plate-temperature.js";
import { shadowPass } from "./layer-shadow.js";
import { layerAnimation } from "./layer-animation.js";
import type { FootagePlan } from "./layer-footage.js";
import { fragment } from "./seek-graph.js";
export function snow({
	graph,
	layout,
	session,
	stages: [tone, balance, vignette, brightness],
}: FootagePlan) {
	const {
		width,
		height,
		values: [speed, temperature = 0.5, tint = 0.5, amount = 0.5, size = 0],
		profile: { clips = [] },
	} = session;
	const toned = graph.stage({
		source: fragment({ bytes: tone }),
		inputs: { u_albedo: 0 },
		uniforms: {
			u_blackColor: [0, 0, 0, 1],
			u_whiteColor: [1, 1, 1, 1],
			u_amount: 0.5,
		},
	});
	const [u_redVec3, u_greenVec3, u_blueVec3] = temperatureMatrix({
		temperature,
		tint,
	});
	const white = graph.stage({
		source: fragment({ bytes: balance }),
		inputs: { u_inputTexture: toned },
		uniforms: { u_redVec3, u_greenVec3, u_blueVec3 },
	});
	const aspect = Math.min(width, height) / Math.max(width, height);
	const roundness = 0.96 - 0.7 * aspect;
	const fade = 0.2 * roundness - 1 + aspect;
	const rolloff =
		fade > 0
			? 1 + (fade / (roundness - 1 + aspect)) * (0.1 / Math.sqrt(aspect) - 1)
			: 1;
	const feather =
		0.5 * (1 - 0.46508 * 0.5 ** 5.21286 - 0.33492 * 0.5) * rolloff;
	const midpoint =
		0.2875 * (1 + 0.04 * (-6.09 * aspect ** 0.881 - 0.14 + 5.33 * aspect));
	const shade = graph.stage({
		source: fragment({ bytes: vignette }),
		inputs: { u_inputTexture: white },
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_halfDiagonalLength: Math.SQRT1_2,
			u_geometricMeanSize: Math.sqrt(width * height) * aspect ** -0.25,
			u_center: [0.5, 0.5],
			u_roundness: -0.2,
			u_midpoint: midpoint,
			u_featherPower: 1 / (0.38 * feather + 0.01),
			u_featherPivot: 0.5 - 0.17 * feather ** 2,
			u_highlight: 0,
			u_opacity: 0.7038888750000006,
			u_color: [0, 0, 0],
			u_transparent: 0,
		},
	});
	let background = graph.stage({
		source: fragment({ bytes: brightness }),
		inputs: { u_inputTexture: shade },
		uniforms: { u_intensity: -0.41 },
	});
	for (const [id, layer] of [
		[3639, -1],
		[3638, -3],
		[3596, -2],
	]) {
		const foreground = layout.place({
			layer,
			id,
			scale: id === 3639 ? 1 : 1 + size * 4,
		});
		background = graph.blend({
			background,
			foreground,
			mode: "add",
			opacity: id === 3638 ? Math.min(1, amount * 2) : 1,
		});
	}
	return {
		timing: { speed },
		clips: clips.map((clip, i) => ({
			...clip,
			keyDuration: i ? 3.003003003003 : 3,
		})),
	};
}

export function rain({ graph, layout, session, stages }: FootagePlan) {
	const {
		width,
		height,
		data,
		values: [speed, amount = 1, weather = 1],
	} = session;
	const gain = layerAnimation(data)({
		name: "LumiLayer_11886-trs-blend#opacity#number",
	});
	const droplets = graph.stage({
		source: fragment({ bytes: stages[3] }),
		inputs: {
			inputImageTexture: layout.place({ layer: -4, id: 11886 }),
			inputImageTexture2: -2,
			inputImageTexture3: -2,
		},
		uniforms: { intensity: 0.5 },
	});
	let background = graph.blend({
		background: 0,
		foreground: droplets,
		mode: "screen",
		opacity: (f) => Math.max(0, gain(f) / 100 + weather - 1),
	});
	for (const id of [11881, 12254]) {
		const layer = graph.stage({
			source: fragment({ bytes: stages[4] }),
			inputs: { u_inputTex: layout.place({ id, layer: -3 }) },
			uniforms: { u_unmult: 1 },
		});
		const leaf = shadowPass({
			graph,
			width,
			height,
			layer,
			mask: -1,
			materials: stages,
			angle: 135,
			distance: 5,
			opacity: 0.15,
			radius: 0,
		});
		background = graph.place({
			layer: leaf,
			pose: (f) => ({
				scaleX: id === 12254 ? -1 : 1,
				opacity: Math.max(0, gain(f) / 100 + amount - 1),
			}),
			over: { background },
		});
	}
	return { timing: { speed, primeOnce: true } };
}

export function dream({
	graph,
	session,
	layout,
	stages: [tone, surface, blur, light],
}: FootagePlan) {
	const {
		width,
		height,
		values: [speed],
	} = session;
	const grey = 0.53725492954254;
	const tint = graph.stage({
		source: fragment({ bytes: tone }),
		inputs: { u_InputTexture: 0 },
		uniforms: {
			u_oriAlpha: 0,
			u_shadowColor: [0, 0, 0, 1],
			u_middleColor: [grey, grey, grey, 1],
			u_highlightColor: [1, 1, 1, 1],
		},
	});
	const mask = layout.place({ id: 45, layer: -1 });
	const bottom = graph.blend({
		background: tint,
		foreground: 0,
		mask: { layer: mask, mode: "luma" },
	});
	let waves = graph.stage({
		source: fragment({ bytes: surface }),
		inputs: { u_inputTexture: layout.place({ id: 333, layer: -2 }) },
		uniforms: { u_property: 5, u_edgeMode: 2 },
	});
	const w = Math.max(1, Math.floor(width / 10)),
		h = Math.max(1, Math.floor(height / 10));
	for (const angle of [0, Math.PI / 2, 0, Math.PI / 2]) {
		waves = graph.stage({
			width: w,
			height: h,
			source: fragment({ bytes: blur }),
			inputs: { u_inputTexture: waves },
			uniforms: {
				u_ScreenParams: [w, h, 1 + 1 / w, 1 + 1 / h],
				u_angle: angle,
				u_steps: 250,
				u_stride: 0.3,
			},
		});
	}
	// The caustic normal contribution is zero. Only the smoothed height map affects refraction.
	const edge = Math.min(width, height);
	graph.stage({
		source: fragment({ bytes: light }).replace(
			"#define v_xy vUv",
			"#define v_xy ((vUv-.5)*u_ScreenParams.xy)"
		),
		inputs: {
			u_heightTexture: waves,
			u_normalTexture: waves,
			u_bottomTexture: bottom,
			u_skyTexture: 0,
		},
		uniforms: {
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_height: edge / 80,
			u_lightMode: 1,
			u_lightDirOrPos: [-width / 2, height / 2, edge * 0.8],
			u_height0: edge / 20,
			u_refract: 1.65,
			u_bottomEdgeMode: 2,
			u_bottomSize: [width, height],
			u_causticsIntensity: 0,
			u_waterColor: [1, 1, 1],
			u_waterOpacity: 0,
			u_skyIntensity: 0,
			u_skyReflect: 0,
			u_skyEdgeMode: 2,
			u_skySize: [width, height],
			u_lightColor: [1, 1, 1],
			u_lightDiffuse: 0,
			u_lightIntensity: 0.37,
			u_diffuse: 2,
			u_specular: 0.7,
			u_specularExp: 12,
		},
	});
	return { timing: { speed } };
}
