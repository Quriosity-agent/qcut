import {
	list,
	numbers,
	readAnimationLiteral,
	table,
	type AnimationValue,
} from "./animation-literal.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { trackValue } from "./layer-keys.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

function opacityCurve({ keys }: { keys: AnimationValue }) {
	const frames = list(keys).map((value) => {
		const [incoming, outgoing, frame, level] = list(value);
		const [inSpeed, influenceIn] = numbers(incoming);
		const [outSpeed, influenceOut] = numbers(outgoing);
		if (
			typeof frame !== "number" ||
			typeof level !== "number" ||
			frame < 0 ||
			level < 0 ||
			level > 100 ||
			inSpeed !== 0 ||
			outSpeed !== 0 ||
			![influenceIn, influenceOut].every((h) => h >= 0 && h <= 100)
		)
			throw new Error("Invalid strobe opacity key.");
		return { frame, level, influenceIn, influenceOut };
	});
	if (frames.length < 2 || frames.length > 4096)
		throw new Error("Incomplete strobe opacity.");
	const [first, ...rest] = frames
		.slice(1)
		.map(({ frame, level, influenceIn }, index) => {
			const previous = frames[index];
			if (frame <= previous.frame)
				throw new Error("Unordered strobe opacity keys.");
			return {
				start: previous.frame,
				end: frame,
				from: previous.level,
				to: level,
				curve: [
					previous.influenceOut / 100,
					0,
					1 - influenceIn / 100,
					1,
				] as const,
			};
		});
	const spans = [first, ...rest] as const;
	const last = frames[frames.length - 1].frame;
	return ({ seconds }: { seconds: number }) => {
		const time = seekSeconds({ seconds }) / 1.25;
		if (time >= 1) return 0;
		return (
			trackValue({
				keys: spans,
				time: (time > 0.999 ? 1 : time) * last,
				subdivisions: 14,
			}) / 100
		);
	};
}
export function strobeGraph({
	width,
	height,
	values,
	script,
	shaders,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	script: Buffer;
	shaders: readonly Buffer[];
}) {
	if (
		shaders.length !== 4 ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new Error("Invalid strobe controls or material.");
	const [intensity = 1, filter = 1] = values;
	const [skin, portrait, dark, light] = shaders;
	const keys = table(
		readAnimationLiteral({
			text: script.toString("utf8"),
			name: "ae_attribute",
			indexedLists: true,
		})
	);
	const graph = layerGraph({ width, height });
	let layer = graph.stage({
		source: fragment({ bytes: skin }),
		inputs: {
			inputTexture: 0,
			skinSegTexture: -2,
			filterBgTexture: -3,
			filterSkinTexture: -4,
		},
		uniforms: { intensity: filter },
	});
	const exposure = fragment({
		bytes: portrait,
		replace: { intensity: "qClock.x" },
	});

	for (const index of [0, 1]) {
		const opacity = opacityCurve({ keys: keys["ADBE_Opacity_" + (index + 1)] });
		const bg = -5 - 2 * index;
		const graded = graph.stage({
			source: exposure,
			inputs: {
				inputTexture: layer,
				mattingTexture: -1,
				filterBgTexture: bg,
				filterHumanTexture: bg - 1,
			},
			uniforms: {},
			clock: (f) => [opacity(f) * intensity],
		});
		layer = graph.stage({
			source: fragment({ bytes: index === 0 ? dark : light }),
			inputs: {
				inputTexture: graded,
				[index === 0 ? "_MainTex" : "_MainTex1"]: -9 - index,
			},
			uniforms: { intensity },
		});
	}
	compositeLastLayer({ graph });
	return graph;
}
