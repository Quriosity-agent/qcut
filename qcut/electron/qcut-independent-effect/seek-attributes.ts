import { list, table, readAnimationLiteral } from "./animation-literal.js";
import { layerChannels } from "./layer-animation.js";

export function seekAttributes({ animation }: { animation?: Buffer | null }) {
	if (!animation) throw new Error("Missing seek attributes.");
	const text = animation
		.toString("utf8")
		.replace("data.ae_attribute =", "local ae_attribute =");
	const tracks = table(readAnimationLiteral({ text, name: "ae_attribute" }));
	// Older Seek exports omit the interpolation field on spatial and relative keys.
	for (const channel of Object.values(tracks)) {
		for (const item of list(channel)) {
			const segment = list(item);
			if (segment.length === 4) segment.push([0]);
		}
	}
	return layerChannels({ tracks });
}
