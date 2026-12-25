import { layerLayout } from "./layer-layout.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { layerElapsed, layerSpeed, imageIndex } from "./layer-session.js";
import { remap } from "./plate.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_LUMI } from "./portrait-lumi-presets.js";

interface Options {
	profile: (typeof PORTRAIT_LUMI)[number];
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
}
export function portraitLumiGraph({
	profile,
	width,
	height,
	values,
	frameRate,
	shaders,
	script,
}: Options) {
	if (
		!Number.isFinite(frameRate) ||
		frameRate <= 0 ||
		![width, height].every((n) => Number.isSafeInteger(n) && n > 0) ||
		shaders.length !== profile.shaders.length ||
		values.some(
			(n) => n !== undefined && (!Number.isFinite(n) || n < 0 || n > 1)
		)
	)
		throw new RangeError("Invalid portrait layer inputs.");
	const graph = layerGraph({ width, height });
	const { layout } = profile;
	const read = layerAnimation({ animation: script });
	const [
		primary = profile.defaultValue,
		x = 0.5,
		y = 0.5,
		size = 0.5,
		strength = 0.5,
	] = values;
	const speed =
		profile.slider === "effects_adjust_speed"
			? layerSpeed({ speed: primary })
			: 1;
	const elapsed = ({ seconds }: { seconds: number }) =>
		layerElapsed({ seconds, speed });
	const time = ({ seconds }: { seconds: number }) =>
		layout === "curtains" ? Math.min(3, seconds) : elapsed({ seconds }) % 3;
	function indices({ seconds }: { seconds: number }) {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid portrait time.");
		const t = elapsed({ seconds });
		const clips = profile.clips.map(({ frames, fps }) => {
			if (layout === "curtains") {
				const frame = Math.round(
					remap({ progress: Math.min(3, t) / 30 }) * 30 * fps
				);
				// The held endpoint is a seek to the final PTS with the decoder still one frame behind.
				return Math.max(0, Math.min(frames - 1, frame) - 1);
			}
			// The opening key spans 3..9 s, then only the 3..6 s range is repeated.
			const calligraphy = layout === "calligraphy";
			const span = calligraphy ? 12 : 3;
			const offset = calligraphy ? 3 : 0;
			const pos =
				calligraphy && t < 9 ? t + offset : time({ seconds }) + offset;
			const frame = Math.round(remap({ progress: pos / span }) * span * fps);
			const looped = !calligraphy && t >= span;
			const first = Math.ceil(
				(Math.floor(t / span) * span * frameRate) / speed
			);
			const loopPrimed =
				looped && time({ seconds: first / frameRate }) < 0.5 / fps;
			return Math.max(
				0,
				(frame % frames) - Number(frame < frames && !loopPrimed)
			);
		});
		const streams = profile.streams.map(({ fps, strips }) =>
			imageIndex({
				time: time({ seconds }),
				span: 3,
				fps,
				frames: strips[0].frames,
				loop: true,
			})
		);
		return { clips, streams };
	}
	const u_ScreenParams = screenParams({ width, height });
	// The source size is zero at startup. The original crop samples the last row.
	const input =
		layout === "fire"
			? graph.stage({
					source: layerShader({
						body: "uniform sampler2D layer; void main(){pixel=texture(layer,vec2(vUv.x,qClock.x==0.?0.:vUv.y));}",
					}),
					inputs: { layer: 0 },
					uniforms: {},
					clock: (f) => [f.seconds],
				})
			: 0;
	const subject = graph.stage({
		source: fragment({ bytes: shaders[layout === "curtains" ? 1 : 0] }),
		inputs: { u_mask: -1, u_albedo: input, u_contour: 0 },
		uniforms: {
			u_hasBgMask: 1,
			u_maskAlpha: 0,
			u_outputType: 1,
			u_maskColor: [1, 1, 1],
			u_threshold: layout === "fire" ? strength * 0.796 : 0.5,
			u_feather: layout === "fire" ? 0 : 0.5,
			u_ScreenParams,
		},
	});
	const { placement } = layerLayout({
		animation: script,
		width,
		height,
		graph,
	});
	const crop = ({
		index,
		dimension,
		id,
	}: {
		index: number;
		dimension: number;
		id: number;
	}) => {
		const { pose, name } = placement({ id });
		const fire = layout === "fire" && name === "1_1";
		const scale = fire ? size * 2 : pose.scale;
		const px = fire ? x : pose.x;
		const py = fire ? y : pose.y;
		return graph.stage({
			source: fragment({ bytes: shaders[layout === "curtains" ? 4 : 3] }),
			inputs: { u_seqTexture: -2 - index },
			uniforms: {
				u_yFlip: 1,
				u_convertAlpha: 0,
				u_ScreenParams,
				u_scale: [scale, scale],
				u_rotation: 0,
				u_position: [Math.fround(px) - 0.5, Math.fround(py) - 0.5],
				u_pivot: [
					Math.fround(pose.pivotX) - 0.5,
					Math.fround(pose.pivotY) - 0.5,
				],
				u_seqTexSize: [dimension, dimension],
				u_cropType: 1,
				u_edgeType: layout === "fire" ? 2 : layout === "spotlight" ? 3 : 0,
				u_opacity: 1,
			},
		});
	};
	switch (layout) {
		case "calligraphy": {
			const flakes = crop({ index: 1, dimension: 500, id: 441 });
			const stars = graph.blend({
				background: 0,
				foreground: flakes,
				mode: "screen",
				opacity: Math.min(1, primary * 2),
			});
			const back = graph.blend({
				background: stars,
				foreground: crop({ index: 2, id: 439, dimension: 500 }),
			});
			const people = graph.blend({ background: back, foreground: subject });
			graph.blend({
				background: people,
				foreground: crop({ index: 0, id: 415, dimension: 500 }),
			});
			break;
		}
		case "spotlight": {
			const back = graph.blend({
				background: 0,
				foreground: crop({ index: 0, dimension: 540, id: 75 }),
			});
			const [tx, ty] = [0, 1].map((axis) =>
				read({ name: "LumiLayer_40-trs-blend#position#vector", axis })
			);
			graph.place({
				layer: subject,
				over: { background: back },
				pose: (f) => {
					const stamp = { time: time(f) };
					return { x: tx(stamp) / 1080, y: 1 - ty(stamp) / 1080 };
				},
			});
			break;
		}
		case "curtains": {
			const back = graph.blend({
				background: 0,
				foreground: crop({ index: 1, id: 222, dimension: 500 }),
			});
			const people = graph.blend({ background: back, foreground: subject });
			const exp = read({ name: "LumiExposure_127-effect0#exposure#number" });
			const dark = graph.stage({
				source: fragment({
					bytes: shaders[0],
					replace: {
						u_redExposure: "qClock.x",
						u_greenExposure: "qClock.x",
						u_blueExposure: "qClock.x",
					},
				}),
				inputs: { u_inputTexture: people },
				uniforms: {
					u_gamma: 2.2,
					u_noUseLinearLight: 0,
					u_redOffset: 0,
					u_greenOffset: 0,
					u_blueOffset: 0,
					u_redGrayscaleCorrection: 1,
					u_blueGrayscaleCorrection: 1,
					u_greenGrayscaleCorrection: 1,
				},
				clock: (f) => [exp({ time: time(f) })],
			});
			const exposure = graph.blend({
				background: people,
				foreground: dark,
				opacity: Math.min(1, primary * 2),
			});
			graph.blend({
				background: exposure,
				foreground: crop({ index: 0, id: 218, dimension: 500 }),
			});
			break;
		}
		case "fire": {
			const flames = crop({ index: 0, dimension: 720, id: 102 });
			const back = graph.place({
				layer: flames,
				over: { background: input, mode: "add" },
				pose: { x: 362 / 720 },
			});
			graph.blend({ background: back, foreground: subject });
			break;
		}
		case "wishes": {
			const inputs = [3, 0, 1, 2];
			const panel = ({ i }: { i: number }) =>
				crop({ index: inputs[i], dimension: 500, id: [290, 279, 283, 319][i] });
			const side = graph.blend({ background: 0, foreground: panel({ i: 0 }) });
			const back = graph.blend({
				background: side,
				foreground: panel({ i: 1 }),
			});
			const people = graph.blend({ background: back, foreground: subject });
			const front = graph.blend({
				background: people,
				foreground: panel({ i: 2 }),
			});
			graph.blend({ background: front, foreground: panel({ i: 3 }) });
			break;
		}
	}
	return { ...graph, indices };
}
