import { writeLayerTransform } from "./animation-transform.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";
import type { layerGraph } from "./layer-composition.js";
import type { FollowFace } from "./follow-crop.js";
import { fragment } from "./seek-graph.js";

const samples = 32;
const center = { x: 0.5, y: 0.5 };

export function faceAnchor() {
	let previous: typeof center | undefined;
	let crowded = false;
	return ({ time, faces }: { time: number; faces: readonly FollowFace[] }) => {
		if (time <= 1 || time >= 89) {
			previous = undefined;
			crowded = false;
		}
		// A crowded shot locks the anchor to the center until the next camera cycle.
		crowded ||= faces.length > 3;
		const first = faces[0];
		const target =
			crowded || !first
				? center
				: {
						x: first.x + first.width * 0.5,
						y: first.y + first.height * 0.75,
					};
		const blend = ({ from, to }: { from: number; to: number }) =>
			Math.fround(from + (to - from) * 0.1);
		previous = previous
			? {
					x: blend({ from: previous.x, to: target.x }),
					y: blend({ from: previous.y, to: target.y }),
				}
			: { x: Math.fround(target.x), y: Math.fround(target.y) };
		return previous;
	};
}

export function detailTracks({ animation }: { animation: Buffer }) {
	const channel = layerAnimation({
		animation,
		trackTable: "AE",
		fullRangeOnMiss: true,
	});
	return {
		scale: channel({ name: "Scale" }),
		rotate: channel({ name: "Rotate" }),
		posX: channel({ name: "Position" }),
		posY: channel({ name: "Position", axis: 1 }),
		exposure: channel({ name: "Exposure" }),
	};
}

function origin({
	extent,
	anchor,
	zoom,
	motion,
}: {
	extent: number;
	anchor: number;
	zoom: number;
	motion: number;
}) {
	const progress = Math.min(1, Math.max(0, (zoom - 1) / 1.277));
	const value = extent * (anchor + (0.5 - anchor) * progress);
	const offset = value + zoom * motion;
	const near = offset - anchor * extent * zoom;
	const far = offset + (1 - anchor) * extent * zoom;
	return value - Math.max(0, near) + Math.max(0, extent - far);
}

export function detailCamera({
	width,
	height,
	values,
	tracks,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	tracks: ReturnType<typeof detailTracks>;
}) {
	const [strength = 1, angle = 1, speed = 1 / 3] = values;
	const rate = 0.5 + 1.5 * speed;
	const unit = Math.min(width, height) / 1080;
	const view = { width: width / unit, height: height / unit };
	const anchor = faceAnchor();
	const parent = { width: 100, height: 100 };
	const matrices = new Float32Array((samples + 1) * 9);
	let exposure = 0;
	function update({
		seconds,
		faces,
	}: {
		seconds: number;
		faces: readonly FollowFace[];
	}) {
		const time = ((seekSeconds({ seconds }) * rate) % 3) * 30;
		const { x: anchorX, y: anchorY } = anchor({ time, faces });
		const image = { ...view, x: 50, y: 50, anchorX, anchorY };
		exposure = tracks.exposure({ time });
		for (let index = 0; index <= samples; index++) {
			const phase = { time: time + (2 * index) / samples };
			const scale = 1 + (tracks.scale(phase) * 0.01 - 1) * strength;
			const rotation = -tracks.rotate(phase) * angle;
			const dx = tracks.posX(phase) - 50;
			const dy = 50 - tracks.posY(phase);
			const x = origin({
				anchor: anchorX,
				extent: view.width,
				zoom: scale,
				motion: dx,
			});
			const y = origin({
				anchor: anchorY,
				extent: view.height,
				zoom: scale,
				motion: dy,
			});
			writeLayerTransform({
				output: matrices,
				offset: index * 9,
				planes: [
					{ ...parent, x, y, scale },
					{ ...parent, x: 50 + dx, y: 50 + dy, rotation },
					image,
				],
			});
		}
	}
	return {
		update,
		screen: [view.width, view.height],
		matrices: () => matrices,
		exposure: () => [exposure],
	};
}

export function detailStages({
	graph,
	camera,
	shaders,
}: {
	graph: ReturnType<typeof layerGraph>;
	camera: ReturnType<typeof detailCamera>;
	shaders: [Buffer, Buffer];
}) {
	const [motion, exposure] = shaders;
	const input = graph.stage({
		source: fragment({ bytes: motion }),
		inputs: { u_sprite: 0 },
		uniforms: { u_screen_size: camera.screen, u_sprite_size: camera.screen },
		samples: [
			{
				name: "u_matrices",
				width: 3,
				count: 3 * (samples + 1),
				sample: camera.matrices,
			},
		],
	});
	graph.stage({
		source: fragment({ bytes: exposure, replace: { u_Intensity: "qClock.x" } }),
		inputs: { u_InputTex: input },
		uniforms: { u_Offset: 0, u_GrayscaleCorrect: 1 },
		clock: camera.exposure,
	});
	return camera.update;
}
