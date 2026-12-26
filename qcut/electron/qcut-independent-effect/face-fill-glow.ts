import { layerAnimation } from "./layer-animation.js";
import { gaussianPass } from "./layer-blur.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { blendFill, fillSticker, type FaceFill } from "./face-fill.js";

export function fillWarmup() {
	let second = false;
	let last = false;
	return ({ time }: { time: number }) => {
		// These overlapping layers share the last bound UV target. It is empty until its first draw.
		const drawSecond = time >= 8 / 30 && time < 42 / 30;
		const drawLast = time >= 71 / 30;
		const hidden = drawSecond && !second ? 102 : drawLast && !last ? 105 : 0;
		second ||= drawSecond;
		last ||= drawLast;
		return hidden;
	};
}

export function alternatingGlow({
	animation,
	controls,
	shaders,
	...surface
}: FaceFill & {
	animation: Buffer;
	controls: number[];
	shaders: Buffer[];
}) {
	if (shaders.length !== 6 || controls.length !== 3)
		throw new Error("Incomplete alternating fill material.");
	const { graph, width, height } = surface;
	const [uv, mask, fill, vertical, horizontal, layer] = shaders;
	const speed = 0.5 + Math.fround(controls[0]) * 1.5;
	const size = Math.fround(1.07) * 2 * Math.fround(controls[1]);
	const alpha = 1.4 * Math.fround(controls[2]);
	const channel = layerAnimation({ animation, subdivisions: 10 });
	const warm = fillWarmup();
	let hidden = 0,
		time = 0;
	const texture = graph.stage({
		clock: ({ seconds }) => {
			time = (Math.fround(seconds) * speed) % 3;
			hidden = warm({ time });
			return [];
		},
		source: fragment({ bytes: uv }),
		inputs: { u_inputTexture: -3 },
		uniforms: {
			u_offsetUV: [0.5, 0.5],
			u_ScreenParams: screenParams({ width, height }),
			u_scaleUV: [size, size],
		},
	});
	const coverage = fillSticker({ ...surface, mask, texture });
	// Five timed layers share one projected surface and two constant colour treatments.
	const paint = [
		[0.617854595, 0.847058833, 0],
		[1, 0.847058892, 0],
	].map((color) => {
		const filled = graph.stage({
			source: fragment({ bytes: fill }),
			inputs: { u_InputTexture: coverage },
			uniforms: { u_Color: color, u_Opacity: 1, u_Alpha: alpha },
		});
		return gaussianPass({
			graph,
			width,
			height,
			x: horizontal,
			y: vertical,
			layer: filled,
			maximum: 50,
			strength: 50,
		});
	});
	let base = 0;
	for (let n = 106; n >= 102; n--) {
		const track = channel({
			name: "LumiLayer_" + n + "-trs-blend#opacity#number",
		});
		base = blendFill({
			graph,
			base,
			front: paint[n % 2],
			layer,
			mode: 11,
			opacity: () => (hidden === n ? 0 : track({ time }) * 0.01),
		});
	}
}
