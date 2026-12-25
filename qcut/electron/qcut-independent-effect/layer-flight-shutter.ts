import type { FlightPlan } from "./layer-flight.js";
import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";
import { cascadeGlow } from "./layer-cascade-glow.js";
import { gaussianPass } from "./layer-blur.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import type { FrameTime } from "./layer-composition.js";

export function flashFlight(plan: FlightPlan) {
	const {
		graph,
		width,
		height,
		frameRate,
		animation,
		values: [
			speed,
			light = 0.25,
			blur = 0.25,
			strength = 0.25,
			atmosphere = 0.25,
			sharp = 0.5,
		],
		stages: [
			key,
			haze,
			post,
			mask,
			xRG,
			yRG,
			xBA,
			yBA,
			mix,
			expose,
			dir,
			edge,
			x,
			y,
		],
	} = plan;
	// Seek sessions pass zero when the project has no frame rate.
	const frameStep =
		frameRate && Number.isFinite(frameRate) && frameRate > 0
			? 1 / frameRate
			: 1 / 30;
	const read = layerAnimation({ animation });
	const fade = ({ seconds, duration }: FrameTime) =>
		Math.min(1, Math.max(0, (Math.max(duration, 3) - seconds) / 0.3));
	const pos = "LumiLayer_56-trs#p0_position#vector";
	const px = read({ name: pos }),
		py = read({ name: pos, axis: 1 });
	const zoom = read({ name: "LumiLayer_56-trs#p0_scale#vector" });
	const gain = read({ name: "LumiExposure_90-effect0#exposure#number" });
	const glow = read({ name: "LumiDeepGlow_92-effect0#exposure#number" });
	const brightness = read({ name: "LumiSGlow_92-effect1#brightness#number" });
	const angle = read({ name: "LumiDirectionBlur_117-effect0#angle#number" });
	const samples = read({
		name: "LumiDirectionBlur_117-effect0#intensity#number",
	});
	const size = read({ name: "LumiLayer_120-trs-blend#scale#vector" });
	const opacity = read({ name: "LumiLayer_120-trs-blend#opacity#number" });
	// Both camera passes multiply the zoom. Translation uses the previous frame's fade.
	const pose = (f: FrameTime) => {
		const previous = fade({ ...f, seconds: f.seconds - frameStep });
		const depth = width / height / Math.tan((19.8 * Math.PI) / 180);
		const perspective =
			f.seconds === 0 || previous < 1 ? depth / (depth + 1 / 960) : 1;
		return {
			x: 0.5 + ((px(f) - 540) * previous * perspective) / 1080,
			y: 0.5 - ((py(f) - 960) * previous * perspective) / 1920,
			scale:
				(1 + (zoom(f) / 100 - 1) * (2 * strength) ** 2 * fade(f) * previous) *
				perspective,
		};
	};
	const screen = {
		u_ScreenParams: [width, height, 1 + 1 / width, 1 + 1 / height],
	};
	const moved = graph.place({ layer: 0, edge: "mirror", pose });
	const layer = graph.stage({
		source: fragment({
			bytes: expose,
			replace: {
				u_redExposure: "qClock.x",
				u_greenExposure: "qClock.x",
				u_blueExposure: "qClock.x",
			},
		}),
		inputs: { u_inputTexture: moved },
		uniforms: {
			u_noUseLinearLight: 0,
			u_gamma: 2.2,
			u_redOffset: 0,
			u_greenOffset: 0,
			u_blueOffset: 0,
			u_redGrayscaleCorrection: 1,
			u_greenGrayscaleCorrection: 1,
			u_blueGrayscaleCorrection: 1,
		},
		clock: (f) => [gain(f) * atmosphere * 2 * fade(f)],
	});
	const bright = cascadeGlow({
		graph,
		width,
		height,
		layer,
		material: [key, haze, post],
		radius: 200,
		gamma: 2.2222,
		threshold: 0,
		smooth: 0,
		exposure: (f) => glow(f) * light * 2 * fade(f),
		intensity: () => 0.35,
		fade,
	});
	const w = Math.min(240, width);
	const lit = splitChannelGlow({
		plan,
		layer: bright,
		materials: [mask, xRG, yRG, xBA, yBA, mix],
		brightness: (f) => brightness(f) * light * 2 * fade(f),
		size: { width: w, height: Math.max(1, Math.floor((height * w) / width)) },
		threshold: 0.5,
		spread: 0.1,
		channels: [1, 1.2, 1.4, 1],
		mirror: true,
		dither: 0.2,
	});
	// The second directional pass has zero samples on the native material.
	const streak = graph.stage({
		source: fragment({
			bytes: dir,
			replace: { u_Angle: "qClock.x", u_Sample: "qClock.y" },
		}),
		inputs: { u_InputTexture: lit },
		uniforms: { ...screen, u_mirrorEdge: 0, u_ExpandFlag: 0, u_Steps: 5 },
		clock: (f) => [90 - angle(f), Math.floor(samples(f)) * blur * 2 * fade(f)],
	});
	const soft = gaussianPass({
		graph,
		width,
		height,
		layer: 0,
		x,
		y,
		strength: sharp * 10,
		quality: 1,
		maximum: 10,
	});
	const edges = graph.stage({
		source: fragment({ bytes: edge, replace: { brightness: "qClock.x" } }),
		inputs: { inputImageTexture: soft },
		uniforms: { ...screen, grayColor: 0, lowerLimit: 0, upperLimit: 1 },
		clock: (f) => [fade(f)],
	});
	const tracing = graph.place({
		layer: edges,
		pose: (f) => {
			const camera = pose(f);
			return {
				...camera,
				scale: (camera.scale * size(f)) / 100,
				opacity: opacity(f) / 100,
			};
		},
	});
	graph.blend({ background: streak, foreground: tracing, mode: "add" });
	// The manager scales both the source time and the loop clock.
	return {
		duration: 5,
		initialSpeed: speed === undefined ? 1 : (0.5 + 1.5 * speed) ** 2,
	};
}
