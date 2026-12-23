import { fragment, openGraphSession, type GraphSession } from "./seek-graph.js";
import type { SEEK_CANVAS_PRESETS } from "./seek-canvas-presets.js";
export type CanvasKind = (typeof SEEK_CANVAS_PRESETS)[number]["kind"];

export function canvasParams({
	kind,
	value,
}: {
	kind: CanvasKind;
	value?: number;
}) {
	const beam = kind === "beam-sweep";
	return {
		speed: beam ? 0.5 + 1.5 * (value ?? 0.33) : 1,
		alphaFactor: beam ? 1 : (value ?? 1.1),
	};
}
export function openCanvasOverlay({
	kind,
	values,
	...session
}: GraphSession & {
	kind: CanvasKind;
	values: readonly (number | undefined)[];
}) {
	const { speed, alphaFactor } = canvasParams({ kind, value: values[0] });
	const source = fragment({ bytes: session.data.fragment });
	return openGraphSession({
		...session,
		streamSpeed: speed,
		passes: [
			{
				// On the untracked path the face mask is black, including for the sticker variants.
				source:
					kind === "beam-sweep"
						? source
						: source.replace(/texture2D\(mask,\s*maskUV\)\.r/g, "0."),
				inputs: { inputImageTexture: 0, _MainTex: -1 },
				uniforms: {
					baseTexWidth: session.width,
					baseTexHeight: session.height,
					fullBlendTexSize: [500, 500],
					alphaFactor,
				},
			},
		],
		clock: () => [],
	});
}
