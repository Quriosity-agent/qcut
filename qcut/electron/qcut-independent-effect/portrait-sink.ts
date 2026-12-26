import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { portraitSeconds, type PortraitPassOptions } from "./portrait-pass.js";
export function sinkClock({
	seconds,
	frameRate,
	speed,
}: {
	seconds: number;
	frameRate: number;
	speed: number;
}) {
	const frame = Math.round(seconds * frameRate);
	if (frame === 0) return [0, 0];
	// The material receives the previous scale on its first visible draw.
	const t = frame === 1 ? 0 : portraitSeconds({ seconds }) * speed;
	return [1 - ((4 * t) % 1) ** 2, 1 - ((2 * t) % 1) ** 2];
}

export function sinkGraph({
	width,
	height,
	shaders,
	values,
	frameRate,
}: PortraitPassOptions) {
	const graph = layerGraph({ width, height });
	// The outline controller writes its fixed radius after processing the range slider.
	const [, hue = 1, speed = 0.33] = values;
	const mask = graph.stage({
		source: fragment({ bytes: shaders[5] }),
		inputs: { inputTexture: -1 },
		uniforms: {},
	});
	// Only the vertical silhouette pass uses point sampling. A rounded
	// multiplication before the offset flips half-texel ties on tall frames.
	function pointTap({ bytes }: { bytes: Buffer }) {
		const source = fragment({ bytes });
		return source
			.replace(
				/textureCoordinate\s*\+\s*vec2\(0\.0,float\((-?)i\)\)\*unit_uv/g,
				"fma(vec2(0.,float($1i)),unit_uv,vUv)"
			)
			.replace(/texture2D\(inputImageTexture,/g, "pointTap(inputImageTexture,")
			.replace(
				"void main",
				`
vec4 pointTap(sampler2D src,vec2 coord){
 ivec2 s=textureSize(src,0);
 return texelFetch(src,clamp(ivec2(coord*vec2(s)),ivec2(0),s-1),0);
}
void main`
			);
	}
	function blur({ input, blurSize }: { input: number; blurSize: number }) {
		let target = input;
		for (const i of [4, 3])
			target = graph.stage({
				source:
					i === 4 && blurSize === 2
						? pointTap({ bytes: shaders[i] })
						: fragment({ bytes: shaders[i] }),
				inputs: { inputImageTexture: target },
				uniforms: { u_ScreenParams: [width, height], blurSize },
			});
		return target;
	}
	const soft = blur({ input: mask, blurSize: 2 });
	const ink = graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { u_oriTex: mask, u_bluredTex: soft, u_colorTex: -2 },
		uniforms: { colorOrRamp: 0, lineColor: [0, 1, 0, 0] },
	});
	const spread = blur({ input: ink, blurSize: 2.3 });
	const outline = graph.stage({
		source: fragment({ bytes: shaders[1], replace: { lineAlpha: "qClock.x" } }),
		inputs: { u_OriTex: ink, u_BlurTex: spread },
		uniforms: {
			bloomIntensity: 1.54,
			bloomColor: [0.97727263, 1, 0, 1],
			radian: 360,
			circleCenter: [0, 0],
		},
		clock: ({ seconds }) => [Number(seconds > 0)],
	});
	graph.stage({
		source: fragment({
			bytes: shaders[0],
			replace: { largeValue: "qClock.x", largeValue2: "qClock.y" },
		}),
		inputs: { u_OutlineTex: outline, u_inputTex: 0 },
		uniforms: { hue },
		clock: ({ seconds }) => sinkClock({ seconds, frameRate, speed }),
	});
	return graph;
}
