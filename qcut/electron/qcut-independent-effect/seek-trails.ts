import { sourceOverStage } from "./source-composite.js";
import { fragment, openGraphSession, type GraphSession } from "./seek-graph.js";
import type { SEEK_TRAILS_PRESETS } from "./seek-trails-presets.js";
export type TrailKind = (typeof SEEK_TRAILS_PRESETS)[number]["kind"];

export function trailInterval({ speed }: { speed?: number }) {
	return speed === undefined ? 1 : 1 + Math.floor(5 * (1 - 0.9 * speed));
}
export function openTrail({
	values,
	frameRate,
	kind,
	...session
}: GraphSession & {
	values: readonly (number | undefined)[];
	frameRate: number;
	kind: TrailKind;
}) {
	const [speed, filterIntensity = 1] = values;
	const stride = trailInterval({ speed });
	return openGraphSession({
		...session,
		history: { frameRate, captures: [{ source: 1, depth: 1, stride }] },
		passes: [
			{
				source: fragment({ bytes: session.data.fragment }),
				inputs: { inputImageTexture: 0, inputImageTextureLookup: -1 },
				history: { inputImageTextureLast: { cache: 0, age: 1 } },
				uniforms:
					kind === "rainbow-trail"
						? {
								filterIntensity,
								blendChannelRGB: [0.6, 0.19, 0],
								intensity: 0.95,
							}
						: { filterIntensity },
			},
			sourceOverStage({ layer: 1 }),
		],
		clock: () => [],
	});
}
