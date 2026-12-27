import type { FrameTime, LayerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

interface Palette {
	palette: readonly (readonly [number, number])[];
	images: readonly unknown[];
}

export function paletteBlend({
	palette,
	frame,
	last,
}: Pick<Palette, "palette"> & { frame: number; last: number }) {
	if (!Number.isFinite(frame) || !Number.isSafeInteger(last) || last < 0)
		throw new RangeError("Invalid color table frame.");
	const t = Math.min(last, Math.max(0, frame));
	const start = Math.floor(t);
	const at = ({ key }: { key: number }) => {
		for (let i = palette.length - 1; i >= 0; i--)
			if (key >= palette[i][0]) return palette[i][1];
		throw new Error("Missing initial color table.");
	};
	return [at({ key: start }), at({ key: Math.ceil(t) }), t - start];
}

export function animatedLut({
	graph,
	bytes,
	profile,
	layer,
	intensity,
	frame,
	last,
}: {
	graph: LayerGraph;
	bytes: Buffer;
	profile: Palette;
	layer: number;
	intensity: number;
	frame: (stamp: FrameTime) => number;
	last: number;
}) {
	const { palette, images } = profile;
	if (
		!images.length ||
		images.length > 15 ||
		palette[0]?.[0] !== 0 ||
		palette.some(
			([key, index], i) =>
				!Number.isSafeInteger(key) ||
				key > last ||
				(i > 0 && key <= palette[i - 1][0]) ||
				!Number.isSafeInteger(index) ||
				index < 0 ||
				index >= images.length
		)
	)
		throw new RangeError("Invalid animated color tables.");
	const names = images.map((_, i) => "qTable" + i);
	// Desktop GLSL requires statically indexed samplers. Select a table per draw, never per pixel.
	const dispatch = names
		.map((name, i) => `if(index<${i}.5)return _f2(color,${name},amount);`)
		.join("\n");
	const lookup = `
uniform sampler2D ${names.join(",")};
vec4 paletteAt(vec4 color,float index,float amount){
 ${dispatch}
 return color;
}
`;
	const source = fragment({ bytes, replace: { u_lutIntensity: "qClock.z" } })
		.replace("void main", lookup + "\nvoid main")
		.replace(
			/_f2\((\w+),\s*u_lut([12]),/g,
			(_, color, table) =>
				`paletteAt(${color},qClock.${table === "1" ? "x" : "y"},`
		);
	if (!source.includes(",qClock.x,") || !source.includes(",qClock.y,"))
		throw new Error("Missing animated color bindings.");
	return graph.stage({
		source,
		inputs: {
			u_src: layer,
			...Object.fromEntries(names.map((name, i) => [name, -1 - i])),
		},
		uniforms: { u_intensity: intensity },
		clock: (stamp) => paletteBlend({ palette, frame: frame(stamp), last }),
	});
}
