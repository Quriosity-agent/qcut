import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

const formats = [
	[720, 1280, 120, 207, 491, 874],
	[720, 960, 116, 146, 486, 653],
	[720, 720, 122, 124, 466, 470],
	[960, 720, 150, 118, 659, 492],
	[1280, 720, 207, 118, 865, 486],
] as const;
interface Size {
	width: number;
	height: number;
}

export function reversalLayout({ width, height }: Size) {
	const aspect = width / height;
	let index = 0;
	while (index + 1 < formats.length) {
		const [w, h] = formats[index],
			[nw, nh] = formats[index + 1];
		if (aspect < (w / h + nw / nh) / 2) break;
		index++;
	}
	const [w, h, x, y, cutW, cutH] = formats[index];
	const scale = Math.min(width / w, height / h);
	const left = (width - w * scale) / 2 + x * scale;
	const top = (height + h * scale) / 2 - y * scale;
	const cover = Math.max((cutW * scale) / width, (cutH * scale) / height);
	const membrane = Math.max(cutW / 999, cutH / 946) * scale;
	return {
		index,
		frame: [w * scale, h * scale],
		image: [
			width * cover,
			height * cover,
			left + (cutW * scale) / 2,
			top - (cutH * scale) / 2,
		],
		grain: [999 * membrane, 946 * membrane, left, top],
	};
}

// Availability checks all ratios. A render session only decodes the active triplet.
export function reversalImages<T>({
	images,
	...size
}: Size & { images: readonly T[] }) {
	const { index } = reversalLayout(size);
	if (images.length !== 3 + 3 * formats.length)
		throw new Error("Invalid film plate set.");
	const start = 3 + index * 3;
	return [...images.slice(0, 3), ...images.slice(start, start + 3)];
}

export function portraitReversalGraph({
	width,
	height,
	values,
	shaders,
}: Size & {
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
}) {
	const graph = layerGraph({ width, height });
	const [filter = 1, intensity = 0, color = 0, texture = 1] = values;
	const [resample, vertical, sharpen, detail, grade, frame] = shaders;
	const long = Math.max(width, height);
	const scale = long > 1000 ? 1.1 : 1000 / long;
	const size = {
		width: Math.max(1, Math.floor(width * scale)),
		height: Math.max(1, Math.floor(height * scale)),
	};
	const image = { imageWidth: size.width, imageHeight: size.height };
	const horizontal = [1, 0],
		verticalStep = [0, 1];
	const first = graph.stage({
		...size,
		source: fragment({ bytes: resample }),
		inputs: { inputImageTexture: 0 },
		uniforms: { ...image, blurRadius: 0, blurStep: horizontal },
	});
	const original = graph.stage({
		...size,
		source: fragment({ bytes: vertical }),
		inputs: { inputImageTexture: first },
		uniforms: { ...image, blurRadius: 0, blurStep: verticalStep },
	});
	const blur = graph.stage({
		...size,
		source: fragment({ bytes: sharpen }),
		inputs: { inputImageTexture: original },
		uniforms: { ...image, blurRadius: 1, blurStep: horizontal },
	});
	const crisp = graph.stage({
		source: fragment({ bytes: detail }),
		inputs: { inputImageTexture: blur, firstBlurTexture: original },
		uniforms: {
			...image,
			blurRadius: 1,
			blurStep: verticalStep,
			sharpness: 1.35,
		},
	});
	const film = graph.stage({
		source: fragment({ bytes: grade }),
		inputs: { inputImageTexture: crisp, inputImageTexture2: -2 },
		uniforms: { uniAlpha: filter },
	});
	const layout = reversalLayout({ width, height });
	const source = fragment({ bytes: frame })
		.replace(
			"#define v_uv1 vUv",
			"uniform vec4 still; uniform vec4 grain; uniform vec2 plate; uniform vec2 canvas;\n#define v_uv1 ((vUv*canvas-still.zw)/still.xy+.5)"
		)
		.replace(
			"#define v_uv2 vUv",
			"#define v_uv2 (((vUv*canvas-grain.zw)/grain.xy)*vec2(1.,-1.))"
		)
		.replace(
			"#define v_uv3 vUv",
			"#define v_uv3 (((vUv-.5)*canvas/plate)*vec2(1.,-1.)+.5)"
		);
	graph.stage({
		source,
		inputs: {
			u_image1: film,
			u_matting: -1,
			u_mapper: -3,
			u_image2: -4,
			u_mask: -5,
			u_text: -6,
			u_image3: -7,
		},
		uniforms: {
			u_img1_min_opacity: 1 - 0.6 * intensity,
			u_img2_opacity: texture,
			u_text_color: color,
			still: layout.image,
			grain: layout.grain,
			plate: layout.frame,
			canvas: [width, height],
		},
	});
	compositeLastLayer({ graph });
	return graph;
}
