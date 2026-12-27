import { camcorderBloom } from "./camcorder-detail.js";
import { layerGraph } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

interface Camera {
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}

export function c300Controls({
	width,
	height,
	values,
}: Omit<Camera, "shaders">) {
	const [filter = 0.75, soft = 1, noise = 1, sharpen = 0, blur] = values;
	const portrait = width < height;
	const scale = Math.max(width, height) / 1280;
	const short = Math.min(width, height);
	const sensor = { width: width / scale, height: height / scale };
	return {
		filter: filter * 0.9,
		soft,
		noise,
		sharpen: sharpen * 12.5 * (portrait ? 1 : 0.6),
		blur: {
			inputWidth: Math.trunc((width / short) * 720),
			inputHeight: Math.trunc((height / short) * 720),
			blurSize: blur === undefined ? 0.4 : blur * 0.4 * (portrait ? 1 : 0.625),
		},
		sensor,
	};
}

export function c300Graph({ width, height, shaders, values }: Camera) {
	if (shaders.length !== 17) throw new Error("Incomplete C300 material.");
	const graph = layerGraph({ width, height });
	const { filter, soft, noise, sharpen, blur, sensor } = c300Controls({
		width,
		height,
		values,
	});
	const grade = graph.stage({
		source: fragment({ bytes: shaders[0] }),
		inputs: {
			inputImageTexture: 0,
			inputImageTexture2: -2,
			skinFilter: -3,
			skinMaskTexture: -1,
		},
		uniforms: { uniAlpha: filter },
	});
	const texture = graph.stage({
		source: fragment({ bytes: shaders[1] }),
		inputs: { inputImageTexture: grade, blendTexture: -4 },
		uniforms: { alphaFactor: 1, blendMode: 1009 },
	});
	const bloom = camcorderBloom({
		graph,
		layer: texture,
		shaders: shaders.slice(2, 8),
		sensor,
		soft,
	});
	const [plate, plateVertex, x, y, high, low, sharp, grain, grainVertex] =
		shaders.slice(8);
	const rotate = width / height <= 0.95;
	const screen = [sensor.width, sensor.height];
	const framed = graph.stage({
		...pairedShaders({ fragment: plate, vertex: plateVertex }),
		inputs: { u_base: bloom, u_src1: -5 },
		uniforms: {
			u_screen_size: screen,
			u_sprite_size: rotate ? [sensor.height, sensor.width] : screen,
			u_scale1: [1, 1],
			u_angle1: rotate ? 90 : 0,
			u_opacity: 1,
		},
	});
	const row = graph.stage({
		source: fragment({ bytes: x }),
		inputs: { inputImageTexture: framed },
		uniforms: blur,
	});
	const softened = graph.stage({
		source: fragment({ bytes: y }),
		inputs: { inputImageTexture: row, input_Texture: framed },
		uniforms: blur,
	});
	const fixed = { width: 720, height: 1280 };
	const bright = graph.stage({
		...fixed,
		source: fragment({ bytes: high }),
		inputs: { inputImageTexture: softened },
		uniforms: {},
	});
	const smooth = graph.stage({
		...fixed,
		source: fragment({ bytes: low }),
		inputs: { inputImageTexture: bright },
		uniforms: { inputWidth: 720, inputHeight: 1280 },
	});
	const detail = graph.stage({
		source: fragment({ bytes: sharp }),
		inputs: {
			inputImageTexture1: bright,
			inputImageTexture2: smooth,
			inputImageTexture3: softened,
		},
		uniforms: { strength: sharpen, inputScale: 1 },
	});
	const aspect = 500 / 281;
	const long = Math.max(width, height),
		short = Math.min(width, height);
	graph.stage({
		...pairedShaders({ fragment: grain, vertex: grainVertex }),
		inputs: { u_base: detail, u_src0: -6 },
		uniforms: {
			u_screen_size: [width, height],
			u_position: [width / 2, height / 2],
			u_anchor: [0.5, 0.5],
			u_angle: width > height ? 0 : 90,
			u_scale: 1,
			u_size: [Math.max(long, short * aspect), Math.max(short, long / aspect)],
			u_opacity0: noise,
		},
	});
	compositeLastLayer({ graph });
	return graph;
}
