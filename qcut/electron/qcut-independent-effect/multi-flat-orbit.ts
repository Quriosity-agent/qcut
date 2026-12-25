import { fragment } from "./seek-graph.js";
import { type FlatScene, resizeSlot, placeFlat } from "./multi-flat-stage.js";
import { sample, option, transform } from "./multi-flat-track.js";
export function orbit({ scene }: { scene: FlatScene }) {
	const { graph, data, width, height, shaders, frame } = scene;
	const source = fragment({
		bytes: shaders[0],
		replace: { u_radius: "qClock.x", u_fade0: "qClock.y", u_fade1: "qClock.z" },
	}).replace("#define v_p vUv", "#define v_p (vUv * u_ScreenParams.xy)");
	const { layers } = data;
	let base = 0;
	// The central entry card moves from above slot 0 to below it when the orbit starts.
	for (const idx of [6, 5, 4, 3, 2, 1, 0, -1]) {
		const s = Math.abs(idx);
		const choices = layers
			.filter((l) => l.refId === "comp_" + s && idx < 0 === (l.ind === 11))
			.map((layer) => ({
				layer,
				radius: option({ layer, name: "radius" }),
				mode: option({ layer, name: "fadeType" }),
			}));
		const active = (t: number) =>
			choices.find(({ layer }) => layer.ip <= t && layer.op > t);
		const slot = resizeSlot({ scene, src: -1 - s });
		const src = graph.stage({
			width,
			height,
			inputs: { u_inputTexture: slot },
			uniforms: {
				u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
			},
			source,
			clock: (f) => {
				const t = frame(f);
				const current = active(t);
				if (!current) return [0, -0.1, 0];
				const r =
					(sample({ value: current.radius, frame: t })[0] *
						Math.min(width, height)) /
					512;
				const outside = sample({ value: current.mode, frame: t })[0] === 2;
				return outside ? [r, 0, 0.1] : [r, -0.1, 0];
			},
		});
		base = placeFlat({
			scene,
			src,
			base,
			clock: (f) => {
				const t = frame(f),
					current = active(t);
				if (!current) return [0, 0, 0, 0, 0, 0, 0];
				const m = transform({
					layer: current.layer,
					frame: t,
					layers,
					dx: (width - data.w) / 2,
					dy: (height - data.h) / 2,
				});
				return [
					m.a * width,
					m.b * width,
					m.c * height,
					m.d * height,
					m.x,
					m.y,
					m.opacity,
				];
			},
		});
	}
	return base;
}
