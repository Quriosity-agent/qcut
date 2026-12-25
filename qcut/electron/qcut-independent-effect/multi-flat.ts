import {
	layerGraph,
	layerShader,
	type FrameTime,
} from "./layer-composition.js";
import {
	type Options,
	type FlatScene,
	resizeSlot,
} from "./multi-flat-stage.js";
import { envelope } from "./multi-flat-envelope.js";
import { orbit } from "./multi-flat-orbit.js";
import { turnPaper } from "./layer-page-turn.js";
import { option, flatTemplate, sample } from "./multi-flat-track.js";

function calendar({ scene }: { scene: FlatScene }) {
	const { graph, width, height, data, frame, shaders } = scene;
	let base = 0;
	for (const [i, layer] of [...data.layers].reverse().entries()) {
		const drawFront = () => {
			const src = resizeSlot({ scene, src: i - 6, flip: true });
			return graph.stage({
				width,
				height,
				inputs: { src },
				uniforms: {},
				source: layerShader({
					body: `
 uniform sampler2D src;
 void main(){
  vec2 p=(vUv-.5)/.85+.5;
  pixel=all(lessThan(abs(p-.5),vec2(.5)))?texture(src,p):vec4(0.);
 }
 `,
				}),
			});
		};
		if (!i) {
			base = drawFront();
			continue;
		}
		const value = option({ layer, name: "inFoldPosition" });
		// At the two authored hold positions the paper pass is either identity or fully clipped.
		const flat = 1111;
		const clipped = -235;
		const foldX = (f: FrameTime) => sample({ value, frame: frame(f) })[0];
		const front = graph.during({
			visible: (f) => foldX(f) !== clipped,
			render: drawFront,
		});
		const page = graph.during({
			visible: (f) => {
				const x = foldX(f);
				return x !== flat && x !== clipped;
			},
			render: () =>
				turnPaper({
					graph,
					bytes: shaders[0],
					front,
					back: front,
					corner: [1, 0],
					radius: 0.2,
					classic: 1,
					fold: (f) => [(foldX(f) * 2) / data.w - 1, 0],
				}),
		});
		Object.assign(graph.passes[page - 2], { width, height });
		Object.assign(graph.passes[page - 1], { width, height });
		base = graph.stage({
			width,
			height,
			inputs: { base, page, front },
			clock: (f) => [foldX(f) === flat ? 1 : 0],
			uniforms: {},
			source: layerShader({
				body: `
 uniform sampler2D base,page,front;
 void main(){
   vec4 top=qClock.x>0.?texture(front,vUv):texture(page,vUv);
   pixel=top+texture(base,vUv)*(1.-top.a);
 }
 `,
			}),
		});
	}
	return base;
}
export function multiFlatGraph({
	data: raw,
	width,
	height,
	speed,
	textures,
	effectId,
	shaders = [],
}: Options) {
	const data = flatTemplate.parse(raw);
	const ring = effectId === "7603629365913586980";
	const turn = effectId === "7584010507246488838";
	const letter = effectId === "7587707773853388051";
	if (!ring && !turn && !letter) throw new Error("Unknown flat template.");
	const count = ring ? 7 : turn ? 6 : 3;
	if (
		data.slots.length !== count ||
		textures.length !== (letter ? 10 : count) ||
		shaders.length !== (letter ? 2 : 1) ||
		data.layers.length !== (ring ? 16 : turn ? 6 : 7)
	)
		throw new Error("Invalid flat template resources.");
	if (
		!Number.isFinite(speed) ||
		speed <= 0 ||
		[...textures, { width, height }].some(
			(size) =>
				![size.width, size.height].every(
					(n) => Number.isSafeInteger(n) && n > 0
				)
		)
	)
		throw new RangeError("Invalid template dimensions or speed.");
	const factor = Math.max(data.w / width, data.h / height);
	const graph = layerGraph({ width, height });
	const scene: FlatScene = {
		graph,
		data,
		width: Math.floor(width * factor),
		height: Math.floor(height * factor),
		shaders,
		textures, // The player quantizes the playhead before applying speed. This can change the active layer at a cut.
		frame: ({ seconds }: FrameTime) =>
			Math.min(
				data.op - 1,
				(Math.round(seconds * 1e6) * speed * data.fr) / 1e6
			),
	};
	const top = ring
		? orbit({ scene })
		: turn
			? calendar({ scene })
			: envelope({ scene });
	graph.stage({
		inputs: { top, base: 0 },
		uniforms: {
			zoom: [(width * factor) / scene.width, (height * factor) / scene.height],
		},
		source: layerShader({
			body: `
 uniform sampler2D base,top;uniform vec2 zoom;
 void main(){
  vec4 layer=texture(top,(${turn ? "vUv" : "vec2(vUv.x,1.-vUv.y)"}-.5)*zoom+.5);
  pixel=layer+texture(base,vUv)*(1.-layer.a);
 }
 `,
		}),
	});
	return graph;
}
