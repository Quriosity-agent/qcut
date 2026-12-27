import type { LayerGraph } from "./layer-composition.js";
import type { Geometry } from "./layer-vertex.js";
import { rigLighting, rigSurface } from "./rig-optics.js";
import { fragment } from "./seek-graph.js";

export function visorGraph({
	graph,
	geometry,
	vertex,
	lens,
	materials,
	sample,
	values,
}: {
	graph: LayerGraph;
	geometry: Geometry;
	vertex: string;
	lens: number[];
	materials: Buffer[];
	sample: () => Float32Array;
	values: readonly (number | undefined)[];
}) {
	if (materials.length !== 3) throw new RangeError("Missing visor materials.");
	const [material, surface, composite] = materials;
	const [color = 1] = values;
	const foreground = graph.stage({
		geometry,
		vertex,
		depthClear: "transparent",
		inputs: {
			attributesImage: -1,
			u_RadianceTex: -2,
			u_IrradianceTex: -3,
			u_AlbedoTexture: -4,
			u_EmissiveTexture: -5,
		},
		uniforms: {
			lens,
			cok: color,
			u_WorldSpaceCameraPos: [0, 0, 40],
			...rigLighting({
				material,
				keys: [
					"Cutoff",
					"AlbedoColor",
					"EmissiveColor",
					"EmissiveIntensity",
					"Metallic",
					"Roughness",
					"IBLRotation",
					"IBLExposure",
					"Intensity",
				],
			}),
		},
		source: rigSurface({ bytes: surface }),
		samples: [{ name: "transforms", width: 4, count: 3, sample }],
	});
	graph.stage({
		inputs: { inputImageTexture: 0, _MainTex: foreground },
		uniforms: {
			scale: 1,
			brightness: 1,
			u_SoulOutScale: 1.5,
			u_Intensity: 1,
		},
		source: fragment({ bytes: composite }),
	});
}
