import { fragment } from "./seek-graph.js";

export function directionalSamples({
	bytes,
	count,
	replace,
}: {
	bytes: Buffer;
	count: "qClock.x" | "qClock.y" | "qClock.w";
	replace?: Record<string, string>;
}) {
	const source = fragment({ bytes, replace }).replace(
		/uniform\s+int\s+GLOWSAMPLE\s*;/,
		"\n#define GLOWSAMPLE int(" + count + ")\n"
	);
	if (!source.includes("#define GLOWSAMPLE int("))
		throw new Error("Missing motion blur sample count.");
	return source;
}
