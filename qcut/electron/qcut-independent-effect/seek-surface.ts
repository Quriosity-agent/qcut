import type { LayerSession } from "./layer-session.js";
import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
} from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";

export function surfacePasses({
	width,
	height,
	values,
	shaders,
}: Pick<LayerSession, "width" | "height" | "values"> & {
	shaders: readonly Buffer[];
}) {
	if (shaders.length !== 6)
		throw new Error("Expected six surface blur shaders.");
	const [blur = 0.5, sharpen = 0.5] = values;
	if (
		![width, height].every((side) => Number.isSafeInteger(side) && side > 0) ||
		![blur, sharpen].every((value) => value >= 0 && value <= 1)
	)
		throw new RangeError("Invalid surface blur settings.");

	const [surface, horizontal, vertical, wide, detail, edges] = shaders.map(
		(bytes) => fragment({ bytes })
	);
	const scale = Math.min(width, height) / 720;
	const inputWidth = width / scale;
	const inputHeight = height / scale;
	const size = {
		imageWidth: Math.trunc(inputWidth),
		imageHeight: Math.trunc(inputHeight),
	};
	const passes: Stage[] = [];
	const base = passes.push({
		source: surface,
		inputs: { inputImageTexture: 0 },
		uniforms: {
			inputWidth,
			inputHeight,
			radius: 0.001 + 7.999 * blur,
			T: 25,
			blurStep: 1,
		},
	});
	const blurStep = 1.4 * sharpen;
	const narrow = { ...size, blurStep, blurRadius: 1 };
	const x = passes.push({
		source: horizontal,
		inputs: { inputImageTexture: base },
		uniforms: narrow,
	});
	const y = passes.push({
		source: vertical,
		inputs: { inputImageTexture: x },
		uniforms: narrow,
	});
	const low = passes.push({
		source: wide,
		inputs: { inputImageTexture: y },
		uniforms: { ...size, blurStep, blurRadius: 2 },
	});

	// Both detail passes are full resolution. Only the adjustable branch
	// retains the portrait sampling grid, even on landscape footage.
	const inputs = { inputImageTexture: low, firstBlurTexture: y };
	const detailBlur = { blurStep: [blurStep, 0], blurRadius: 2 };
	const adjustable = passes.push({
		source: detail,
		inputs,
		uniforms: {
			...detailBlur,
			imageWidth: 720,
			imageHeight: 1280,
			sharpness: 5 * sharpen,
		},
	});
	const fixed = passes.push({
		source: detail,
		inputs,
		uniforms: { ...detailBlur, ...size, sharpness: 5 },
	});
	const strength = sharpen === 0 ? 0 : Math.sqrt(0.5 * sharpen + 0.5);
	const layer = passes.push({
		source: edges,
		inputs: {
			inputImageTexture: base,
			inputImageTexture1: fixed,
			oriImageTexture: adjustable,
		},
		uniforms: {
			strengthW: 10 * strength,
			strengthB: 10 * strength,
			alphaB: 2.5 * strength,
			widthB: 0.7 * strength,
			alphaW: 5 * strength,
			widthW: strength,
		},
	});
	passes.push(sourceOverStage({ layer }));
	return passes;
}

export function openSurface({ ...session }: LayerSession) {
	return openGraphSession({
		...session,
		passes: surfacePasses({ ...session, shaders: materialStages(session) }),
		clock: () => [],
	});
}
