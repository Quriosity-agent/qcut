import { fragment } from "./seek-graph.js";
import type { FrameTime } from "./layer-composition.js";
import type { KineticPlan } from "./layer-kinetic.js";
export function channelGlow({
	plan,
	layer,
	materials: [mask, xRG, yRG, xBA, yBA, blend],
	brightness,
	screenMode = false,
}: {
	plan: KineticPlan;
	layer: number;
	materials: readonly Buffer[];
	brightness: (f: FrameTime) => number;
	screenMode?: boolean;
}) {
	const { width, height, graph } = plan;
	const amber = plan.kind === "prism-bounce";
	const w = Math.min(screenMode ? 360 : 240, width);
	const h = Math.max(1, Math.floor((height * w) / width));
	const size = { width: w, height: h };
	const radius = [1, 1.2, 1.4, 1].map((c) => Math.fround(0.1 * w * c));
	const sigma = radius.map((r) => 2 * Math.fround(r / Math.fround(2.4)) ** 2);
	const selected = graph.stage({
		...size,
		source: fragment({ bytes: mask }).replace(/\bsmooth\b/g, "qSmooth"),
		inputs: { inputTexture: layer },
		uniforms: {
			threshold: amber ? 0 : screenMode ? 0.3 : 0.5,
			color: [0, 0, 0],
			glowFromAlpha: 0,
		},
	});
	function pair({ x, y }: { x: Buffer; y: Buffer }) {
		let input = selected;
		for (const bytes of [x, y]) {
			const source = fragment({ bytes }).replace(
				/texture2D\(inputTexture, (uv[12]|_[0-9]+)\)/g,
				"texture2D(inputTexture,1.-abs(1.-mod($1,vec2(2.))))"
			);
			input = graph.stage({
				...size,
				source,
				inputs: { inputTexture: input },
				uniforms: {
					u_ScreenParams: [w, h, 1 / w, 1 / h],
					ColorRadius: radius,
					ColorSigma: sigma,
					MaxRadius: screenMode ? 13 : 30,
					...(amber ? { dither: 0.2 } : {}),
					edgeMode: 1,
				},
			});
		}
		return input;
	}
	const rg = pair({ x: xRG, y: yRG });
	const ba = pair({ x: xBA, y: yBA });
	return graph.stage({
		source: fragment({ bytes: blend, replace: { brightness: "qClock.x" } }),
		inputs: {
			inputTexture: layer,
			blurTexture1: rg,
			blurTexture2: ba,
			bgTexture: 0,
		},
		uniforms: {
			u_ScreenParams: [width, height, 1 / width, 1 / height],
			GlowColor: amber ? [1, 0.982408, 0.844665] : [1, 1, 1],
			combine: Number(screenMode || amber),
			glowUnderSource: 0,
			sourceOpacity: 1,
			hasBgTex: 0,
			lightBackground: 0,
			bgBrightness: 1,
			bgTextureSize: [1, 1],
		},
		clock: (f) => [brightness(f)],
	});
}
