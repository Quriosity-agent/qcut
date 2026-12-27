import { fragment, type Stage } from "./seek-graph.js";

export function firstTemporalDraw() {
	let first = true;
	return ({ historyChange }: { historyChange?: number }) => {
		if (historyChange !== 1) first = historyChange !== 2;
		return Number(first);
	};
}

export function dvDetail({
	width,
	height,
	x,
	y,
	input,
	step,
	sharpness,
}: {
	width: number;
	height: number;
	x: Buffer;
	y: Buffer;
	input: number;
	step: number;
	sharpness: number;
}): [Stage, Stage] {
	const uniforms = {
		imageWidth: width,
		imageHeight: height,
		blurRadius: 2,
		blurStep1: step,
	};
	return [
		{
			source: fragment({ bytes: x }),
			inputs: { inputImageTexture: input },
			uniforms,
		},
		{
			source: fragment({ bytes: y }),
			inputs: { inputImageTexture: input + 1, firstBlurTexture: input },
			uniforms: { ...uniforms, sharpness },
		},
	];
}
