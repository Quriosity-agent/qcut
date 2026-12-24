import {
	layerShader,
	type FrameTime,
	type LayerGraph,
} from "./layer-composition.js";

// A fixed worker target holds a smaller active viewport that changes with blur strength.
export function flightViewport({
	width,
	height,
	scale,
}: {
	width: number;
	height: number;
	scale: (frame: FrameTime) => number;
}) {
	return ({ ...frame }: FrameTime) => {
		const ratio = scale(frame);
		return [
			Math.max(1, Math.floor(width * ratio)),
			Math.max(1, Math.floor(height * ratio)),
		];
	};
}
export function cropSource({ source }: { source: string }) {
	return source.replace(
		/void main\(\)\s*\{/,
		"void main(){if(any(greaterThan(gl_FragCoord.xy,qClock.zw))){pixel=vec4(0.);return;}"
	);
}
export function apertureControls({
	width,
	height,
	strength,
	quality,
}: {
	width: number;
	height: number;
	strength: (frame: FrameTime) => number;
	quality: number;
}) {
	const intensity = (frame: FrameTime) => Math.max(0, strength(frame) / 79);
	const sample = (frame: FrameTime) => intensity(frame) ** 0.35;
	const dimensions = flightViewport({
		width,
		height,
		scale: (frame) => 1 + (0.3 + 0.1 * quality - 1) * sample(frame),
	});
	return {
		intensity,
		prefilter: (frame: FrameTime) => 22 * 0.7 * sample(frame),
		clock: (frame: FrameTime) => [
			7.5 * 0.7 * intensity(frame),
			sample(frame),
			...dimensions(frame),
		],
		expand: ({ graph, layer }: { graph: LayerGraph; layer: number }) =>
			graph.stage({
				source: layerShader({
					body: `uniform sampler2D blurred;
 void main(){
 vec2 point=clamp(vUv*qClock.xy,vec2(.5),qClock.xy-.5);
 pixel=texture(blurred,point/vec2(textureSize(blurred,0)));
 }`,
				}),
				inputs: { blurred: layer },
				uniforms: {},
				clock: dimensions,
			}),
	};
}
