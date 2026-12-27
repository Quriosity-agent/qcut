import { coinLayers } from "./portrait-coins.js";
import { pinkBackground } from "./portrait-background.js";
import { paperCutLayers } from "./portrait-paper-cut.js";
import { heartLayers } from "./portrait-hearts.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { flightExposure } from "./layer-flight-exposure.js";
import { cloudLayers, lightningLayers } from "./portrait-weather.js";
import { primedClipFrame } from "./clip-clock.js";
import { portraitCutout } from "./portrait-cutout.js";
import { layerLayout } from "./layer-layout.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import {
	layerElapsed,
	layerSpeed,
	loopTrim,
	imageIndex,
	trimmedCycle,
} from "./layer-session.js";
import { remap } from "./plate.js";
import { sequenceCrop } from "./layer-sequence-crop.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_LUMI } from "./portrait-lumi-presets.js";

interface Options {
	mesh?: Buffer;
	readFace?: () => FacePropSample | null;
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
	mesh,
	width,
	height,
	values,
	frameRate,
	shaders,
	script,
	readFace,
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
	if (layout === "coins")
		return coinLayers({
			mesh,
			graph,
			width,
			height,
			shaders,
			streams: profile.streams,
			values,
			read,
		});
	if (layout === "pink")
		return pinkBackground({
			graph,
			width,
			height,
			frameRate,
			values,
			script,
			shaders,
			clips: profile.clips,
			read,
		});
	if (layout === "paper-cut")
		return paperCutLayers({
			graph,
			width,
			height,
			shaders,
			script,
			values,
			read,
		});
	const [
		primary = profile.defaultValue,
		x = 0.5,
		y = 0.5,
		size = 0.5,
		strength = 0.5,
	] = values;
	const speed =
		profile.slider === "effects_adjust_speed"
			? layerSpeed({ speed: layout === "hearts" ? values[0] : primary })
			: 1;
	const elapsed = ({ seconds }: { seconds: number }) =>
		layerElapsed({ seconds, speed });
	const cycle =
		layout === "clouds"
			? 4 - loopTrim
			: layout === "grunge" || layout === "roses" || layout === "hearts"
				? trimmedCycle
				: 3;
	const time = ({ seconds }: { seconds: number }) =>
		layout === "curtains" ? Math.min(3, seconds) : elapsed({ seconds }) % cycle;
	if (layout === "hearts")
		return heartLayers({
			graph,
			width,
			height,
			script,
			shaders,
			streams: profile.streams,
			time,
			read,
			readFace,
		});
	function indices({ seconds }: { seconds: number }) {
		if (!Number.isFinite(seconds) || seconds < 0)
			throw new RangeError("Invalid portrait time.");
		const t = elapsed({ seconds });
		const clips = profile.clips.map(({ frames, fps }) => {
			if (layout === "lightning" || layout === "clouds") {
				const span = layout === "clouds" ? 5 : 30;
				return primedClipFrame({
					frameRate,
					seconds,
					period: cycle / speed,
					position: ({ time: stamp }) => {
						const t = elapsed({ seconds: stamp });
						return {
							lap: Math.floor(t / cycle),
							offset:
								Math.round(
									remap({ progress: (t % cycle) / span }) * span * fps
								) % frames,
						};
					},
				});
			}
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
			const looped = !calligraphy && t >= cycle;
			const first = Math.ceil(
				(Math.floor(t / cycle) * cycle * frameRate) / speed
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
				span: layout === "roses" ? 6 : 3,
				fps,
				frames: strips[0].frames,
				loop: true,
			})
		);
		return { clips, streams };
	}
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
	const subject = portraitCutout({
		graph,
		width,
		height,
		input,
		bytes: shaders[layout === "curtains" ? 1 : 0],
		threshold:
			layout === "lightning"
				? 0.177
				: layout === "fire"
					? strength * 0.796
					: 0.5,
		feather: layout === "lightning" ? 1 : layout === "fire" ? 0 : 0.5,
		maskOnly: layout === "grunge",
	});
	const { placement } = layerLayout({
		animation: script,
		width,
		height,
		graph,
	});
	const edgeTypes: Partial<Record<Options["profile"]["layout"], number>> = {
		fire: 2,
		spotlight: 3,
		grunge: 1,
	};
	const edgeType = edgeTypes[layout] ?? 0;
	const crop = ({
		index,
		dimension,
		id,
		sourceHeight = dimension,
		zoom = 1,
		opacity = 1,
	}: {
		index: number;
		dimension: number;
		sourceHeight?: number;
		zoom?: number;
		opacity?: number;
		id: number;
	}) => {
		const { pose, name } = placement({ id });
		const fire = layout === "fire" && name === "1_1";
		const scale = fire ? size * 2 : pose.scale * zoom;
		const px = fire ? x : pose.x;
		const py = fire ? y : pose.y;
		return sequenceCrop({
			graph,
			bytes: shaders[layout === "curtains" ? 4 : 3],
			width,
			height,
			input: -2 - index,
			dimension,
			sourceHeight,
			edgeType,
			pose: { x: px, y: py, pivotX: pose.pivotX, pivotY: pose.pivotY, scale },
			opacity,
		});
	};
	switch (layout) {
		case "clouds":
			cloudLayers({ graph, input, subject, crop, shaders, values });
			break;
		case "lightning":
			lightningLayers({
				graph,
				input,
				subject,
				crop,
				shaders,
				values,
				read,
				width,
				height,
				time,
			});
			break;
		case "grunge": {
			const paper = graph.blend({
				background: 0,
				foreground: crop({ index: 0, dimension: 700, id: 130 }),
			});
			const matte = graph.stage({
				inputs: { u_inputTexture: subject },
				uniforms: { u_num: 2 },
				source: fragment({ bytes: shaders[4] }),
			});
			const people = graph.blend({
				background: paper,
				foreground: 0,
				mask: { layer: matte, mode: "luma" },
			});
			const [tx, ty] = ["X", "Y"].map((axis) =>
				read({
					name: "LumiChromaticAberration_133-effect0#offset" + axis + "#number",
				})
			);
			graph.stage({
				inputs: { u_inputTexture: people },
				uniforms: {},
				source: fragment({
					bytes: shaders[5],
					replace: { u_offsetX: "qClock.x", u_offsetY: "qClock.y" },
				}),
				clock: (f) => {
					const stamp = { time: time(f) };
					return [tx(stamp) * 0.2, ty(stamp) * 0.2];
				},
			});
			break;
		}
		case "roses": {
			// The crop ratio stays pinned to the first texture, even after its 1x2 placeholder.
			const zoom = 1 + (values[1] ?? profile.secondaryDefault) * 0.5;
			const sparkles = crop({
				index: 0,
				dimension: 1,
				sourceHeight: 2,
				id: 218,
				opacity: values[2] ?? 1,
			});
			const back = graph.blend({
				background: 0,
				foreground: sparkles,
				mode: "add",
			});
			const rose = graph.blend({
				background: back,
				foreground: crop({ index: 1, dimension: 800, id: 220, zoom }),
			});
			// The lightweight layer program never reads the authored opacity track.
			const people = graph.blend({ background: rose, foreground: subject });
			graph.blend({
				background: people,
				foreground: crop({ index: 2, dimension: 800, id: 214, zoom }),
			});
			break;
		}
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
			const dark = flightExposure({
				graph,
				bytes: shaders[0],
				layer: people,
				exposure: (f) => exp({ time: time(f) }),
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
