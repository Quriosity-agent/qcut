import type { PORTRAIT_BILLBOARDS } from "./portrait-billboard-presets.js";
import { bodyFacePlane } from "./body-face-plane.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { sequenceFrameIndex } from "./sequence.js";

interface Inputs {
	profile: (typeof PORTRAIT_BILLBOARDS)[number];
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	readFace?: () => FacePropSample | null;
}

export function billboardGraph({
	width,
	height,
	profile,
	shaders,
	values,
	readFace,
}: Inputs) {
	if (
		!readFace ||
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1)) ||
		shaders.length !== profile.shaders.length
	)
		throw new RangeError("Invalid portrait billboard inputs.");
	const graph = layerGraph({ width, height });
	const [
		shift = profile.defaultValue,
		size = profile.secondaryDefault,
		alpha = profile.extraControls[0].defaultValue,
		background = profile.extraControls[1].defaultValue,
	] = values;
	const radius = 10 + 40 * size;
	const caption = bodyFacePlane({
		graph,
		width,
		height,
		bytes: shaders[0],
		texture: -2,
		previous: 0,
		alpha,
		readFace,
		visible: () => alpha > 0,
		placement: {
			space: "camera",
			offset: [-1.6, 50 * (shift - 0.8), 0],
			scale: [1.778 * radius, radius],
		},
	});
	const restore = graph.stage({
		inputs: { u_MaskTex: -1, u_input: 0, u_albedo: caption },
		uniforms: {},
		source: fragment({ bytes: shaders[1] })
			.replace("#define uv0 vUv", "")
			.replace("#define uv1 vUv", "#define uv1 vec2(vUv.x,1.-vUv.y)"),
	});
	const uv =
		width < height ? "vec2(1.-vUv.y,1.-vUv.x)" : "vec2(vUv.x,1.-vUv.y)";
	graph.stage({
		inputs: { basic: restore, _MainTex: -3 },
		uniforms: { u_alpha: background },
		source: fragment({ bytes: shaders[2] })
			.replace("#define uv1 vUv", "#define uv1 " + uv)
			.replace("uniform int blendMode;", "const int blendMode=0;"),
	});
	return {
		...graph,
		indices: ({ seconds }: { seconds: number }) => ({
			clips: [],
			streams: profile.streams.map(({ fps, strips: [{ frames }] }, layer) =>
				sequenceFrameIndex({
					profile: { frames, fps },
					seconds:
						layer === 0 && seconds > 1.875
							? 1.875 + ((seconds - 1.875) % 3)
							: seconds,
				})
			),
		}),
	};
}
