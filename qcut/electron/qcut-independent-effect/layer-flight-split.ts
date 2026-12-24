import { layerSpeed } from "./layer-session.js";
import { readCurveSet } from "./animation-curves.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment } from "./seek-graph.js";
import type { FlightPlan } from "./layer-flight.js";

export function splitCrop({
	width,
	height,
	values,
	animation,
	graph,
	stages: [soft, crop, combine, cropVertex, combineVertex],
}: FlightPlan) {
	const [speed = 1 / 3, zoom = 0, horizontal = 0.5, vertical = 0.5, blur = 0] =
		values;
	const rate = layerSpeed({ speed });
	const unit = 720 / Math.min(width, height);
	const screen = [width * unit, height * unit];
	const size = Math.max(...screen);
	const text = animation?.toString("utf8") ?? "";
	const layers = [1, 2, 3].map(
		(j) =>
			readCurveSet({
				name: "layer" + j,
				tracks: ["ADBE Position"],
				text,
				iterations: 17,
			})[0]
	);
	const shader = pairedShaders({ fragment: crop, vertex: cropVertex });
	function cut({
		layer,
		x = 0.5,
		y,
		scale,
	}: {
		layer: number;
		x?: number;
		y: number;
		scale: number;
	}) {
		return graph.stage({
			...shader,
			uniforms: {
				u_screen_size: screen,
				u_size: screen,
				u_position: [x, y],
				u_scale: scale,
			},
			inputs: { u_base: layer },
		});
	}
	const input = cut({
		layer: 0,
		x: 0.5 + zoom * (horizontal - 0.5),
		y: 0.5 + zoom * (vertical - 0.5),
		scale: 1 + zoom,
	});
	const blurSource = fragment({ bytes: soft });
	let layer = input;
	for (let pass = 0; pass < 6; pass++) {
		const horizontalPass = pass % 2 === 0;
		layer = graph.stage({
			source: blurSource,
			inputs: { u_tex: layer },
			uniforms: {
				u_radius: 10 * blur,
				u_step_x: horizontalPass ? 1 / screen[0] : 0,
				u_step_y: horizontalPass ? 0 : 1 / screen[1],
			},
		});
	}

	graph.stage({
		...pairedShaders({
			fragment: combine,
			vertex: combineVertex,
			replace: {
				u_position1: "qClock.xy",
				u_position2: "qClock.zw",
				u_position3: "qExtra.xy",
			},
		}),
		inputs: {
			u_src1: cut({ layer, y: 0.75, scale: 2 }),
			u_src2: input,
			u_src3: cut({ layer, y: 0.25, scale: 2 }),
			u_msk1: -1,
			u_msk2: -2,
			u_msk3: -3,
		},
		uniforms: { u_screen_size: screen, u_mask_size: [size, size] },
		clock: ({ seconds }) =>
			layers.flatMap((layer, i) => {
				const [x, y] = layer({
					seconds: (rate * Math.round(seconds * 1e6)) / 1e6,
				});
				return [
					0.5 + ((x / 1200 - 0.5) * size) / screen[0],
					0.5 + ((0.5 - (y - [93, 150, 0][i]) / 1200) * size) / screen[1],
				];
			}),
	});
	return {};
}
