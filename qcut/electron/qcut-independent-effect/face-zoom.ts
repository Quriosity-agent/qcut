import { createCanvas } from "@napi-rs/canvas";
import { seekSeconds } from "./effect-clock.js";
import type { panelAssets, openPanel } from "./face-panel.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { decodeViewfinder } from "./face-viewfinder.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { compositeLastLayer } from "./source-composite.js";

type Options = Pick<
	Parameters<typeof openPanel>[0],
	"width" | "height" | "profile" | "signal" | "values" | "readFace"
> & {
	file: string;
	assets: NonNullable<Awaited<ReturnType<typeof panelAssets>>>;
};

export function cameraLayout({ ratio }: { ratio: number }) {
	const base = { wheelY: 977, wheelScale: 1.28, stopY: 0, cropScale: 1.1 };
	if (ratio < 9 / 19 + 0.01)
		return {
			...base,
			labelY: 0.225,
			labelScale: 0.15,
			pointer: 90,
			stop: 728,
			scale: 0.2,
		};
	if (ratio < 9 / 16 + 0.01)
		return {
			...base,
			labelY: 0.265,
			labelScale: 0.24,
			pointer: -10 + ((0.56 - ratio) * 50) / 0.06,
			stop: 738,
			scale: 0.23,
			cropScale: 1,
		};
	if (ratio < 0.76)
		return {
			...base,
			labelY: 0.36 - ((0.75 - ratio) * 2.5) / 7,
			labelScale: 0.2,
			pointer: -200 + ((0.74 - ratio) * 5000) / 7,
			stop: 688,
			scale: 0.3,
		};
	const wide = { wheelY: 1077, wheelScale: 1.28, stopY: 0.1, cropScale: 4 };
	if (ratio < 1.01)
		return {
			...wide,
			labelY: 0.425 - ((1 - ratio) * 0.07) / 0.1666,
			labelScale: 0.1 + 0.3 * (1 - ratio),
			pointer: -400 + ((1 - ratio) * 175) / 0.1666,
			stop: 478,
			scale: 0.9,
		};
	if (ratio < 4 / 3 + 0.01)
		return {
			...wide,
			labelY: 0.3,
			labelScale: 0.09,
			pointer: -100,
			stop: 588,
			scale: 0.5,
			wheelScale: 0.95,
		};
	return {
		...wide,
		labelY: 0.335,
		labelScale: 0.08,
		pointer: -200,
		stop: 488,
		scale: 0.5,
		wheelY: 1277,
	};
}

export function magnification({ angle }: { angle: number }) {
	if (angle > 15) return Math.floor(5 + ((42 - angle) * 5) / 27);
	if (angle > -12.65) return Math.floor(10 + ((15 - angle) * 10) / 27.65);
	if (angle > -28.88) return Math.floor(20 + ((-12.65 - angle) * 10) / 16.15);
	if (angle >= -40) return Math.floor(30 + ((-28.88 - angle) * 7) / 8.42);
	return Math.floor(50 + ((-48 - angle) * 10) / 9) - 1;
}

function verticalBias({ ratio }: { ratio: number }) {
	if (Math.abs(ratio - 9 / 16) < 0.15) return ratio - 0.35;
	if (ratio >= 1.3) return ratio - 1.5;
	if (ratio >= 0.5 && ratio < 1) return ratio - 0.1;
	return 0;
}

export function cameraMotion({
	animation,
	width,
	height,
	values,
}: Pick<Options, "width" | "height" | "values"> & { animation: Buffer }) {
	const read = layerAnimation({ animation, subdivisions: 10 });
	const xy = (name: string) =>
		[0, 1].map((axis) =>
			read({ name: "LumiLayer_14-trs#" + name + "#vector", axis })
		);
	const [x, y] = xy("position");
	const [shakeX, shakeY] = xy("p0_position");
	const zoom = read({ name: "LumiLayer_14-trs#scale#vector" });
	const spin = read({ name: "LumiLayer_65-trs-blend#rotation#number" });
	const wheel = read({ name: "LumiLayer_65-trs-blend#opacity#number" });
	const pointer = read({ name: "LumiLayer_75-trs-blend#opacity#number" });
	const [speed = 0, intensity = 1, size = 1, horizontal = 0.5, vertical = 0.5] =
		values;
	const rate = 0.3 + Math.fround(speed) * 2.2;
	const gain = (Math.fround(size) * 4.15) / 3.6;
	const ratio = width / height;
	const bias = verticalBias({ ratio });
	let faceX = 0.5,
		faceY = 0.5,
		previous = -1;
	return ({
		seconds,
		duration,
		sample,
	}: {
		seconds: number;
		duration: number;
		sample?: FacePropSample | null;
	}) => {
		const t = seekSeconds({ seconds });
		if (t < previous) {
			faceX = 0.5;
			faceY = 0.5;
		}
		previous = t;
		const point = sample?.points[44];
		if (point) {
			faceX = point.x / width;
			faceY = point.y / height;
		}
		const remaining = Math.max(0, Math.max(2.8, duration) - t);
		const time =
			remaining < 1.2
				? 3 - remaining
				: t <= 1.5
					? t
					: 1.5 + ((t - 1.5) % (1.8 - 1.5));
		const fade = Math.min(remaining / 0.6, 1);
		const angle = 42 + (spin({ time }) - 42) * gain;
		const alpha = pointer({ time }) / 100;
		const enter = zoom({ time: Math.min(1.5, t * rate) });
		const exit =
			remaining * rate < 1.2 ? zoom({ time: 3 - remaining * rate }) : enter;
		const scale = 1 + (Math.min(enter, exit) / 100 - 1) * gain * 0.4;
		const offset = 270 * (2 * scale - 1) * (scale - 1);
		const frame = { time: t % 3 };
		return {
			scene: {
				x:
					0.5 +
					(x(frame) -
						540 +
						(shakeX(frame) - 540) * intensity +
						(1 - faceX - horizontal) * offset) /
						1080,
				y:
					0.5 -
					(y(frame) -
						960 +
						(shakeY(frame) - 960) * intensity +
						((1 - faceY - vertical + bias) * offset) / ratio) /
						1920,
				scale,
			},
			angle,
			fade,
			wheel: wheel({ time }) / 100,
			pointer: alpha,
			label: magnification({ angle }),
			opacity: Math.min(1, alpha * 1.25 * fade * Math.min(1, t)),
		};
	};
}

const tile = { width: 160, height: 64 };
function labels() {
	const width = tile.width * 8,
		height = tile.height * 8;
	const canvas = createCanvas(width, height);
	const ctx = canvas.getContext("2d");
	ctx.font = "bold 40px Arial, sans-serif";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = "#ffce00";
	for (let i = 0; i < 64; i++)
		ctx.fillText(
			String(i / 10) + "×",
			tile.width * ((i % 8) + 0.5),
			tile.height * (Math.floor(i / 8) + 0.5)
		);
	return {
		width,
		height,
		pixels: Buffer.from(ctx.getImageData(0, 0, width, height).data),
	};
}

export async function openCameraZoom({
	file,
	profile,
	width,
	height,
	signal,
	values,
	assets,
	readFace,
}: Options) {
	const { images, animation } = assets;
	if (images.length !== 4) throw new Error("Missing zoom camera overlays.");
	const motion = cameraMotion({ width, height, values, animation });
	const ratio = width / height;
	const hud = cameraLayout({ ratio });
	const graph = layerGraph({ width, height });
	let now = motion({ seconds: 0, duration: 3 });
	const scene = graph.place({ layer: 0, pose: () => now.scene });
	const wheel = graph.place({
		layer: -1,
		fit: "fit",
		over: { background: scene },
		pose: () => ({
			scale: hud.wheelScale,
			angle: now.angle,
			y: 0.5 - hud.wheelY / 1920,
			opacity: now.wheel,
		}),
	});
	const stop = graph.place({
		layer: -2,
		fit: "fill",
		over: { background: wheel },
		pose: () => ({
			scale: hud.scale / hud.cropScale,
			x: 0.5 - 4 / 1080,
			y: 0.5 - hud.stop / 1920 - hud.stopY * hud.scale,
			opacity: now.fade,
		}),
	});
	const shutter = graph.place({
		layer: -3,
		fit: "fit",
		over: { background: stop },
		pose: () => ({
			scale: 0.15,
			x: 0.5 + (431 + (ratio >= 1.01 ? 20 : 0)) / 1080,
			y: 0.5 - (826 - Math.max(0, ratio - 1) * 80) / 1920,
			opacity: now.fade,
		}),
	});
	const pointer = graph.place({
		layer: -4,
		fit: "fit",
		over: { background: shutter },
		pose: () => ({
			scale: 0.1,
			x: 0.5 + 2 / 1080,
			y: 0.5 - (392 + hud.pointer) / 1920,
			opacity: now.pointer,
		}),
	});
	const size = (hud.labelScale * Math.min(width, height)) / 240;
	graph.stage({
		source: layerShader({
			body: `
   uniform sampler2D sourceFrame, labels;
   uniform vec2 scale;
   void main(){
    pixel=texture(sourceFrame,vUv);
    vec2 uv=(vUv-vec2(.5,qClock.z))*scale;
    if(max(abs(uv.x),abs(uv.y))<.5){
     vec2 cell=vec2(mod(qClock.x,8.),floor(qClock.x/8.));
     vec4 label=texture(labels,(cell+.5+vec2(uv.x,-uv.y))/8.);
     pixel=mix(pixel,vec4(label.rgb,1.),qClock.y*label.a);
    }
   }`,
		}),
		inputs: { sourceFrame: pointer, labels: -5 },
		uniforms: {
			scale: [width / (size * tile.width), height / (size * tile.height)],
		},
		clock: () => [now.label, now.opacity, hud.labelY],
	});
	compositeLastLayer({ graph });
	const textures = profile.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		images.map((png, i) => decodeViewfinder({ png, ...textures[i], signal }))
	);
	// The pointer texture includes a baked readout below the center.
	pixels[3].fill(0, textures[3].width * textures[3].height * 2);
	const atlas = labels();
	pixels.push(atlas.pixels);
	textures.push({ width: atlas.width, height: atlas.height });
	return openFrameWorker({
		file,
		width,
		height,
		signal,
		pixels,
		material: {
			passes: graph.passes,
			extendedClock: true,
			clockSlots: graph.clockSlots,
			textures,
		},
		prepare: async ({ input, seconds, duration }) => {
			const sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			now = motion({ sample, seconds, duration });
			return [graph.timing({ time: seconds, seconds, duration })];
		},
	});
}
