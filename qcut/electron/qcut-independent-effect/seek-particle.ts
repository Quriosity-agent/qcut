import {
	fragment,
	materialStages,
	openGraphSession,
	type Stage,
	type GraphSession,
} from "./seek-graph.js";
import type { SeekParticleKind } from "./seek-particle-presets.js";

interface Controls {
	kind: SeekParticleKind;
	values: readonly (number | undefined)[];
}
export function particleGraph({
	kind,
	values,
	width,
	height,
	fragments,
}: Controls & { width: number; height: number; fragments: Buffer[] }) {
	const [a, b, c] = values;
	if (fragments.length !== (kind === "heart-river" ? 2 : 3))
		throw new Error("Missing particle layer.");
	const passes: Stage[] = [];
	// Some packages initialize at unit speed before the first slider event.
	const speed =
		a === undefined &&
		(kind === "sakura" || kind === "heart-river" || kind === "star-rush")
			? 1
			: 0.5 + 1.5 * (a ?? 0.33);
	const size = { baseTexWidth: width, baseTexHeight: height };
	function overlay({
		input,
		blendMode = 0,
		alphaFactor = 1,
		fullBlendTexSize = [500, 500],
	}: {
		input: number;
		blendMode?: number;
		alphaFactor?: number;
		fullBlendTexSize?: number[];
	}) {
		const bytes = fragments[passes.length];

		const source = fragment({ bytes });
		passes.push({
			source,
			inputs: { inputImageTexture: passes.length, _MainTex: input },
			uniforms: { ...size, alphaFactor, fullBlendTexSize, blendMode },
		});
	}
	switch (kind) {
		case "star-rush":
			for (const blendMode of [17, 13])
				overlay({
					input: -2,
					blendMode,
					alphaFactor: b,
					fullBlendTexSize: [540, 960],
				});
			passes.push({
				source: fragment({ bytes: fragments[2] }),
				inputs: { inputImageTexture: 2, inputImageTexture2: -1 },
				uniforms: { uniAlpha: c ?? 1 },
			});
			break;
		case "heart-river":
			overlay({
				input: -1,
				blendMode: 21,
				alphaFactor: c,
				fullBlendTexSize: [300, 300],
			});
			passes.push({
				source: fragment({
					bytes: fragments[1],
					replace: { timer: "qClock.x" },
				}),
				inputs: { inputImageTexture: 1 },
				uniforms: {
					...size,
					effects_adjust_intensity: b === undefined ? 0 : 3.5 - 3 * b,
				},
			});
			break;
		case "sakura":
		case "doodle":
			for (const input of [-1, -2])
				overlay({ input, alphaFactor: kind === "doodle" ? c : b });
			overlay({ input: -3, alphaFactor: b, fullBlendTexSize: [720, 960] });
			break;
	}
	return {
		passes,
		streamSpeed: speed,
		premultiply: "*",
		clock: ({ seconds }: { seconds: number }) => [
			(Math.round(seconds * 1e6) / 1e6) * speed,
		],
	};
}
export function openSeekParticle({ ...args }: GraphSession & Controls) {
	const graph = particleGraph({ ...args, fragments: materialStages(args) });
	return openGraphSession({ ...args, ...graph });
}
