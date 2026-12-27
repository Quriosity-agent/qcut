import { panelSlotCount } from "./effect-landmarks.js";
import {
	facePlanes,
	localFaceUV,
	type CaptureFrame,
	type CaptureOptions,
} from "./face-capture.js";
import { seekSeconds } from "./effect-clock.js";
import { fragment } from "./seek-graph.js";

export function blurBarPlanes({
	sample,
	width,
	height,
}: Pick<CaptureOptions, "width" | "height"> & Pick<CaptureFrame, "sample">) {
	return facePlanes({
		slots: panelSlotCount,
		sample,
		width,
		height,
		strip: { width: 1, height: 1 },
		layout: ({ slot }) => ({
			space: "roll",
			offset: slot === 0 ? [0, 0.494, 0] : [0.132, 0.494, -1.349159],
			scale: [2.8, 1],
		}),
	});
}

export function blurBarMaterial({
	graph,
	width,
	height,
	controls: [filter, noise, horizontal, vertical, blur],
	shaders,
}: CaptureOptions) {
	if (shaders.length !== 6) throw new Error("Expected six local blur stages.");
	const reduced = {
		width: Math.max(1, Math.floor(width * 0.9)),
		height: Math.max(1, Math.floor(height * 0.9)),
	};
	const color = graph.stage({
		inputs: { inputImageTexture: 0 },
		uniforms: { filterIntensity: filter },
		source: fragment({ bytes: shaders[0] }),
	});
	const grain = graph.stage({
		...reduced,
		inputs: { inputImageTexture: color },
		uniforms: { slider_value: 2 * noise },
		clock: ({ seconds }) => [seekSeconds({ seconds })],
		source: fragment({ bytes: shaders[1], replace: { uTime: "qClock.x" } }),
	});
	const original = graph.stage({
		inputs: { GrayTex: grain },
		uniforms: {
			offsetB: 0.005,
			offsetG: 0.001,
			horzIntensity: 4 * horizontal - 2,
			vertIntensity: 4 * vertical - 2,
		},
		source: fragment({ bytes: shaders[2] }),
	});
	// The blur kernel uses a fixed 720 x 1280 design canvas even on landscape input.
	const uniforms = { inputWidth: 720, inputHeight: 1280, blurSize: 10 * blur };
	const across = graph.stage({
		inputs: { inputImageTexture: original },
		uniforms,
		source: fragment({ bytes: shaders[3] }),
	});
	const blurred = graph.stage({
		...reduced,
		inputs: { inputImageTexture: across },
		uniforms,
		source: fragment({ bytes: shaders[4] }),
	});
	let rows = Array<number>(panelSlotCount * 9).fill(0);
	const source = fragment({ bytes: shaders[5] }).replace(
		/void\s+main\s*\(\s*\)/,
		"void drawBar()"
	);
	graph.stage({
		inputs: { orgTex: original, bgTex: blurred },
		uniforms: { unialpha: blur },
		samples: [
			{
				name: "planes",
				width: 3,
				count: panelSlotCount * 3,
				sample: () => rows,
			},
		],
		source: `${source}
${localFaceUV({ slots: panelSlotCount })}
void main(){
 vec2 uv;
 for(int row=0;row<${panelSlotCount * 3};row+=3){
  if(faceUV(row,uv)){drawBar();return;}
 }
 pixel=texture(orgTex,vUv);
}`,
	});
	return ({ sample }: CaptureFrame) => {
		rows = blurBarPlanes({ sample, width, height });
		return [];
	};
}
