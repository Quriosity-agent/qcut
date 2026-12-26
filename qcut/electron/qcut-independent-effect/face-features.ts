import type { FaceLensOptions } from "./face-lens.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

const anchors = [
	2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 43, 44, 45, 46, 74,
	77, 84, 90, 87, 98, 102, 93, 47, 48, 49, 50, 51, 80, 81, 82, 83,
];
const pairs = anchors.length / 2;

export function featureLocations({
	sample,
	width,
	height,
}: {
	sample?: FacePropSample | null;
	width: number;
	height: number;
}) {
	const coords = new Float32Array(anchors.length * 2);
	if (!sample) return coords;
	for (const [i, id] of anchors.entries()) {
		const { x, y } = sample.points[id];
		coords[2 * i] = x / width;
		coords[2 * i + 1] = 1 - y / height;
	}
	return coords;
}

function featureShader({ bytes }: { bytes: Buffer }) {
	const shader = fragment({ bytes, replace: { faceCount: "qClock.x" } });
	return shader
		.replace(
			"out vec4 pixel;",
			`out vec4 pixel;\nuniform vec4 featurePairs[${pairs}];`
		)
		.replace(/uniform\s+vec2\s+location(\d+)\s*;/g, (_, name: string) => {
			const id = Number(name);
			if (id >= anchors.length) throw new Error("Invalid feature anchor.");
			return `\n#define location${name} featurePairs[${Math.floor(id / 2)}].${id % 2 ? "zw" : "xy"}\n`;
		});
}

export function featureGraph({
	width,
	height,
	shaders,
	readFace,
}: Pick<FaceLensOptions, "width" | "height" | "shaders" | "readFace">) {
	const graph = layerGraph({ width, height });
	const slots = [new Float32Array(pairs * 4), new Float32Array(pairs * 4)];
	const active = [0, 0];
	let source = 0;
	for (const slot of [0, 1]) {
		source = graph.stage({
			source: featureShader({ bytes: shaders[slot] }),
			inputs: {
				inputImageTexture: source,
				inputImageTexture2: -1,
				inputImageTexture3: -2,
			},
			uniforms: {
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
				mouthScale: 1 / 2.19,
				eyeScale: 0.63,
				eyeRadiusScale: 0.435,
				noseScale: 1 / 0.833,
				noseMove: 1,
				mouthMove: 0.6925, // The compiled material omits the Lua corner adjustment.
				mouthCornerScale: 0,
				mouthMaskScale: 0.1,
			},
			clock: () => [active[slot]],
			samples: [
				{
					name: "featurePairs",
					width: 4,
					count: pairs,
					sample: () => slots[slot],
				},
			],
		});
	}
	graph.stage({
		source: fragment({ bytes: shaders[2] }),
		inputs: { u_src: source, u_lut: -3 },
		uniforms: { u_intensity: 0.5 },
	});
	return {
		...graph,
		indices: () => [],
		update() {
			const sample = readFace?.() ?? null;
			active[0] = sample?.secondary ? 2 : sample ? 1 : 0;
			active[1] = active[0];
			slots[0] = featureLocations({ sample, width, height });
			slots[1] = featureLocations({ sample: sample?.secondary, width, height });
		},
	};
}
