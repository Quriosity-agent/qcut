import { nearestAspect } from "./layer-layout.js";
import { layerShader } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { type FlatScene, resizeSlot, placeFlat } from "./multi-flat-stage.js";
import {
	type FlatLayer,
	option,
	sample,
	transform,
} from "./multi-flat-track.js";

function decoration({
	scene,
	layer,
	src,
}: {
	scene: FlatScene;
	layer: FlatLayer;
	src: number;
}) {
	const { width, height, textures, graph, shaders, frame } = scene;
	const size = textures[-src - 1];
	const choices = (layer.ef?.[0].ef ?? [])
		.filter(
			(e) =>
				e.nm.startsWith("specify_") &&
				sample({ value: option({ layer, name: e.nm }), frame: 0 })[0] === 1
		)
		.map((e) => e.nm.slice(8));
	const key = nearestAspect({ aspect: width / height, choices });
	const field = (name: string) => option({ layer, name: name + "_" + key });
	const read = (name: string) => sample({ value: field(name), frame: 0 });
	const [x, y] = read("position");
	const [angle] = read("rotation");
	const [scale] = read("scale");
	const opacity = field("opacity");
	return graph.stage({
		width,
		height,
		inputs: { u_seqTexture: src },
		uniforms: {
			u_yFlip: 1,
			u_convertAlpha: 0,
			u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			u_scale: [scale / 100, scale / 100],
			u_rotation: (angle * Math.PI) / 180,
			u_position: [x / 1080 - 0.5, 0.5 - y / 1080],
			u_pivot: [0, 0],
			u_seqTexSize: [size.width, size.height],
			u_cropType: 1,
			u_edgeType: 3,
		},
		clock: (f) => [sample({ value: opacity, frame: frame(f) })[0] / 100],
		source: fragment({
			bytes: shaders[1],
			replace: { u_opacity: "qClock.x" },
		}).replace("#define uv0 vUv", "#define uv0 vec2(vUv.x,1.-vUv.y)"),
	});
}
function over({
	scene,
	base,
	src,
	mask,
}: {
	scene: FlatScene;
	base: number;
	src: number;
	mask?: number;
}) {
	const { graph, width, height } = scene;
	return graph.stage({
		width,
		height,
		inputs: { base, src, ...(mask ? { mask } : {}) },
		uniforms: {},
		source: layerShader({
			body: `
 uniform sampler2D base,src,mask;
 void main(){
 vec4 top=texture(src,vUv)${mask ? "*texture(mask,vUv).a" : ""};
 pixel=top+texture(base,vUv)*(1.-top.a);
 }
 `,
		}),
	});
}
export function envelope({ scene }: { scene: FlatScene }) {
	const { graph, width, height, data, shaders, textures, frame } = scene;
	const internal = data.assets.find((a) => a.id === "comp_0")?.layers;
	if (!internal) throw new Error("Missing envelope layers.");
	const layers = internal;
	const images = data.slots.map((s) => s.asset_id);
	images.push(
		...data.assets.filter((a) => a.p && !images.includes(a.id)).map((a) => a.id)
	);
	const texture = ({ id }: { id: string }) => {
		const index = images.indexOf(id);
		if (index < 0) throw new Error("Missing envelope texture.");
		return -1 - index;
	};
	const dx = (width - data.w) / 2,
		dy = (height - data.h) / 2;
	function draw({
		layer,
		base = 0,
		comp,
	}: {
		layer: FlatLayer;
		base?: number;
		comp?: number;
	}) {
		if (!layer.refId) throw new Error("Missing envelope source.");
		const ref = comp ? 0 : texture({ id: layer.refId });
		const slot = ref >= -data.slots.length;
		const src = comp ?? (slot ? resizeSlot({ scene, src: ref }) : ref);
		const size = slot ? scene : textures[-ref - 1];
		return placeFlat({
			scene,
			src,
			base,
			clock: (f) => {
				const m = transform({
					layer,
					frame: frame(f),
					layers,
					dx: slot ? dx : 0,
					dy: slot ? dy : 0,
				});
				return [
					m.a * size.width,
					m.b * size.width,
					m.c * size.height,
					m.d * size.height,
					m.x + (slot ? 0 : dx),
					m.y + (slot ? 0 : dy),
					m.opacity,
				];
			},
		});
	}
	let stack = 0;
	for (const layer of [...layers].reverse()) {
		if (!layer.refId || layers.some((l) => l.tp === layer.ind)) continue;
		const matte = layers.find((l) => l.ind === layer.tp);
		if (!matte) {
			stack = draw({ layer, base: stack });
			continue;
		}
		const src = draw({ layer });
		const mask = draw({ layer: matte });
		stack = over({ scene, base: stack, src, mask });
	}
	const filtered = graph.stage({
		width,
		height,
		inputs: { inputImageTexture: stack },
		uniforms: { FBS: [width, height] },
		source: fragment({ bytes: shaders[0] }),
	});
	const background = decoration({
		scene,
		layer: data.layers[5],
		src: texture({ id: "image_9" }),
	});
	let base = draw({ layer: data.layers[4], base: background, comp: filtered });
	for (const layer of data.layers.slice(0, 3).reverse()) {
		const ribbon = decoration({
			scene,
			layer,
			src: texture({ id: "image_0" }),
		});
		base = over({ scene, base, src: ribbon });
	}
	return base;
}
