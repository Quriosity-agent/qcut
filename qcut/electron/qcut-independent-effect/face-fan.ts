import { alphaCut } from "./layer-alpha.js";
import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";
import { blendFill, fillSticker, type FaceFill } from "./face-fill.js";
import { faceLayer, type TrackedLayer } from "./face-layer.js";

export function fanClock() {
	// Projected origin of the authored layer before the first detection.
	let priorX = 3.483442,
		priorY = 5.189511;
	return ({
		camera,
		angle,
		aspect,
	}: {
		camera?: readonly number[];
		angle: number;
		aspect: number;
	}) => {
		const c = Math.cos(angle),
			s = Math.sin(angle);
		// The layer pivot is read before the next head transform is published.
		const nx = priorX * aspect;
		const x = nx * (1 - c) - priorY * s,
			y = priorY * (1 - c) + nx * s;
		if (camera) {
			const scale = ((32 / 9) * aspect) / -camera[11];
			priorX = (camera[9] * scale) / aspect;
			priorY = camera[10] * scale;
		}
		return [aspect * c, -aspect * s, s, c, x, y];
	};
}
export function fanLayers({
	animation,
	shaders,
	controls,
	...surface
}: FaceFill &
	TrackedLayer & {
		animation: Buffer;
		shaders: Buffer[];
		controls: number[];
	}) {
	if (shaders.length !== 5 || controls.length !== 3)
		throw new Error("Incomplete face fan material.");
	const [sprite, vertex, mask, fill, layer] = shaders;
	const { graph, width, height, current } = surface;
	const [speed, size, opacity] = controls.map(Math.fround);
	const factor = 0.5 + size * 1.5;
	const aspect = width / height;
	const depth = aspect / Math.tan((19.8 * Math.PI) / 180);
	const rotation = layerAnimation({ animation, subdivisions: 10 })({
		name: "LumiAnimSeqFace_4103-effect0#rotation#number",
	});
	const angle = ({ seconds }: { seconds: number }) =>
		(rotation({
			time: (Math.round(seconds * 1e6) * 1e-6 * speed) % (3 - 0.00001),
		}) *
			Math.PI) /
		180;
	const coverage = fillSticker({ ...surface, mask, texture: -3 });
	const ink = graph.stage({
		source: fragment({ bytes: fill }),
		inputs: { u_InputTexture: coverage },
		uniforms: { u_Color: [0, 0, 0], u_Opacity: 1, u_Alpha: 1 },
	});
	const cut = alphaCut({ graph, layer: 0, mask: ink });
	const tracked = { ...surface, vertex, fragment: sprite, opacity };
	const blades = faceLayer({
		...tracked,
		texture: -4,
		size: [800, 800],
		scale: 5.6 * factor,
		offset: [0, -2 / 3, 1],
		angle,
	});
	const spin = fanClock();
	const mixed = graph.stage({
		source: fragment({ bytes: layer })
			.replace(
				"uniform mat4 u_mvMat;",
				"uniform float distanceZ;\n#define u_mvMat mat4(qClock.xy,0.,0.,qClock.zw,0.,0.,0.,0.,1.,0.,qExtra.xy,-distanceZ,1.)\n"
			)
			.replace(
				"uniform mat4 u_pMat;",
				"uniform vec2 lens;\n#define u_pMat mat4(lens.x,0.,0.,0.,0.,lens.y,0.,0.,0.,0.,0.,0.,0.,0.,-1.,5.)\n"
			),
		inputs: { u_sourceTexture: cut, u_baseTexure: blades },
		uniforms: {
			distanceZ: depth,
			lens: [aspect / depth, 1 / depth],
			u_hasTrs: 1,
			u_hasSourceTexture: 1,
			u_hasBaseTexture: 1,
			u_hasBlend: 1,
			u_alpha: 1,
		},
		clock: (f) => spin({ angle: angle(f), aspect, camera: current()?.camera }),
	});
	const body = faceLayer({
		...tracked,
		texture: -5,
		size: [800, 800],
		scale: 5.4 * factor,
		offset: [-13 / 90, -7 / 18, 1],
		rotateWithFace: false,
	});
	const base = blendFill({ graph, layer, front: body });
	blendFill({ graph, layer, front: mixed, base });
}
