import { cameraClock, type FlashControls } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import type { LayerGraph } from "./layer-composition.js";
import { splitChannelGlow } from "./layer-kinetic-glow.js";
import { edgeSharpen, screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { readSeekTracks } from "./seek-keyframes.js";

interface FlashPlate extends FlashControls {
	scripts: readonly Buffer[];
}

export function sharpFlashRate({ speed }: { speed?: number }) {
	if (speed === undefined) return 1;
	if (!(speed >= 0 && speed <= 1)) throw new RangeError("Invalid flash rate.");
	// Two successive slider mappings use the same breakpoint with different outputs.
	const rate =
		speed < 0.33
			? (speed / 0.33) * 0.25
			: ((speed - 0.33) / 0.67) * 0.75 + 0.25;
	return (
		(rate < 0.33 ? (rate / 0.33) * 0.5 : ((rate - 0.33) / 0.67) * 0.5 + 0.5) * 3
	);
}

export function sharpFlashMotion({ values, scripts }: FlashPlate) {
	if (scripts.length !== 2) throw new Error("Missing flash animation.");
	const [speed, amount = 0] = values;
	const rate = sharpFlashRate({ speed });
	const config = { text: scripts[0].toString(), counts: [32, 42, 32, 2] };
	const horizontal = readSeekTracks({ ...config, vectorAxis: 0 });
	const vertical = readSeekTracks(config);
	const grade = readSeekTracks({ text: scripts[1].toString(), counts: [2, 2] });
	const cycle = 81 / 30;
	const radians = Number(Math.PI.toFixed(5));
	return cameraClock({
		evaluate: ({ seconds }) => {
			const t = seekSeconds({ seconds });
			const loop = { progress: (t % cycle) / cycle };
			const [x] = horizontal(loop);
			const [y, angle, radius] = vertical(loop);
			const alpha = vertical({ progress: ((t * rate) % (5 / 30)) / cycle })[3];
			const [blur] = grade({ progress: Math.min(t / cycle, 1) });
			const shade = grade(loop)[1];
			return {
				offset: [(x - 360) * amount, (y - 640) * amount],
				streak: [
					(radius / 300) * amount,
					(-angle / 180) * radians,
					t,
					rate,
					alpha / 100,
				],
				grade: [blur / 30, shade / 100],
			};
		},
	});
}

export function faceSharpFlash(
	options: FlashPlate & {
		graph: LayerGraph;
		shaders: readonly Buffer[];
		coverage: number;
	}
) {
	const { graph, shaders, width, height, coverage, values } = options;
	if (shaders.length !== 16) throw new Error("Invalid sharp flash material.");
	const [, , offset = 0, intensity = 1, quantity = 0.6] = values;
	const motion = sharpFlashMotion(options);
	const screen = screenParams({ width, height });
	const base = graph.stage({
		inputs: { inputImageTexture: 0 },
		source: fragment({
			bytes: shaders[1],
			replace: { moveX: "qClock.x", moveY: "qClock.y" },
		}),
		uniforms: { u_ScreenParams: screen },
		clock: (f) => motion(f).offset,
	});
	let plate = base;
	for (const [index, bytes] of shaders.slice(2, 5).entries()) {
		const flash = index === 2;
		plate = graph.stage({
			source: fragment({
				bytes,
				replace: {
					blurIns: "qClock.x",
					blurAngle: "qClock.y",
					...(flash ? { speed: "qClock.w", darkIns2: "qExtra.x" } : {}),
				},
			}).replace("wiggle(iTime*speed", "wiggle(qClock.z*speed"),
			inputs: { inputImageTexture: plate, ...(flash ? { darkImg: -4 } : {}) },
			uniforms: { u_ScreenParams: screen, blurSize: index === 0 ? 15 : 1 },
			clock: (f) => motion(f).streak,
		});
	}
	const detail = edgeSharpen({
		graph,
		width,
		height,
		layer: plate,
		materials: shaders.slice(5, 8),
		samples: 16,
		edgeSamples: 16,
		faceMask: coverage,
		quantity: quantity * 6,
	});
	const glow = splitChannelGlow({
		plan: { graph, width, height },
		layer: detail,
		materials: shaders.slice(8, 14),
		threshold: 0.609,
		spread: 0.102,
		quality: 30.4,
		mirror: true,
		brightness: () => 1.207,
		palette: { texture: -5, offset, intensity },
		size: {
			width: Math.min(360, width),
			height:
				width <= 360 ? height : Math.max(1, Math.floor((height / width) * 360)),
		},
	});
	let graded = glow;
	for (const [index, bytes] of shaders.slice(14).entries()) {
		graded = graph.stage({
			inputs: {
				inputImageTexture: graded,
				...(index ? { filterTex: -6 } : {}),
			},
			source: fragment({
				bytes,
				replace: {
					blurIns: "qClock.x",
					...(index ? { darkIns: "qClock.y" } : {}),
				},
			}),
			uniforms: { u_ScreenParams: screen, blurSize: 2 },
			clock: (f) => motion(f).grade,
		});
	}
}
