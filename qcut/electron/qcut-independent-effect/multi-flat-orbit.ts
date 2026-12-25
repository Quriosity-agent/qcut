import type { FrameTime } from "./layer-composition.js";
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
		const placement = (f: FrameTime) => {
			const t = frame(f),
				current = active(t);
			if (!current) return null;
			const m = transform({
				layer: current.layer,
				frame: t,
				layers,
				dx: (width - data.w) / 2,
				dy: (height - data.h) / 2,
			});

			// The two transformed edge vectors bound the rotated card, including partially visible corners.
			const rx = width * m.a,
				ry = width * m.b,
				sx = height * m.c,
				sy = height * m.d;
			if (
				m.x + Math.min(0, rx) + Math.min(0, sx) >= width ||
				m.y + Math.min(0, ry) + Math.min(0, sy) >= height ||
				m.x + Math.max(0, rx) + Math.max(0, sx) <= 0 ||
				m.y + Math.max(0, ry) + Math.max(0, sy) <= 0
			)
				return null;
			return m;
		};
		const src = graph.during({
			visible: (f) => placement(f) !== null,
			render: () => {
				const image = scene.textures[s];
				const exactSize = width === image.width && height === image.height;
				const slot = exactSize ? -1 - s : resizeSlot({ scene, src: -1 - s });
				return graph.stage({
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
			},
		});
		base = placeFlat({
			scene,
			src,
			base,
			clock: (f) => {
				const m = placement(f);
				if (!m) return [0, 0, 0, 0, 0, 0, 0];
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
