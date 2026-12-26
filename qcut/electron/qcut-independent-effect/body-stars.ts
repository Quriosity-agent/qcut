import { bodyFacePlane } from "./body-face-plane.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { LayerGraph } from "./layer-composition.js";

export function addStars({
	layer,
	...options
}: {
	layer: number;
	graph: LayerGraph;
	width: number;
	height: number;
	bytes: Buffer;
	readFace: () => FacePropSample | null;
	visible: () => boolean;
}) {
	let previous = layer;
	for (const side of [1, -1]) {
		previous = bodyFacePlane({
			...options,
			texture: -3,
			previous,
			screen: true,
			placement: { offset: [side * 7, -1.5, 0], scale: [-side * 5.22, 4.44] },
		});
	}
}
