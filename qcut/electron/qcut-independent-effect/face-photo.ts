import { seekSeconds } from "./effect-clock.js";
import type { panelAssets, openPanel } from "./face-panel.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { landmarkRectangle } from "./face-rectangle.js";
import { decodeViewfinder } from "./face-viewfinder.js";
import { layerAnimation } from "./layer-animation.js";
import { layerGraph, layerShader } from "./layer-composition.js";
import { openFrameWorker } from "./lumi-session.js";
import { decodeLayerPng } from "./rgba-texture.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

type Options = Pick<
	Parameters<typeof openPanel>[0],
	"width" | "height" | "profile" | "signal" | "values" | "readFace"
> & {
	file: string;
	assets: NonNullable<Awaited<ReturnType<typeof panelAssets>>>;
};

export function focusSquare({
	sample,
	width,
	height,
}: {
	sample?: FacePropSample | null;
	width: number;
	height: number;
}) {
	if (!sample) return { scale: 0 };
	const { points } = sample;
	const { width: span } = landmarkRectangle({
		sample,
		width,
		height,
		compact: true,
	});
	const middle = (points[0].x + points[46].x + points[32].x) / (3 * width);
	const edge = 326 * 4 * (0.5 + 2 * span);
	return {
		scaleX: edge / 1080,
		scaleY: edge / 1920,
		x: Math.max(0.1, Math.min(0.9, middle)),
		y: 1 - points[46].y / height,
	};
}

export function photoClock({
	animation,
	speed,
}: {
	animation: Buffer;
	speed?: number;
}) {
	const read = layerAnimation({ animation });
	const focus = read({ name: "AE_Transform_77-trs#opacity#number" });
	const flash = read({ name: "AE_Transform_76-trs#opacity#number" });
	const rate = speed === undefined ? 1 : 0.5 + 1.5 * speed;
	return ({ seconds, duration }: { seconds: number; duration: number }) => {
		const elapsed = seekSeconds({ seconds });
		const time = (elapsed * rate) % 3;
		const opacity = focus({ time }) / 100;
		// The host reserves 200 ms of the three-second minimum for detection.
		const end = Math.max(2_800_000, Math.round(duration * 1e6));
		const remaining = end - Math.round(seconds * 1e6);
		return {
			opacity,
			capture: opacity === 1,
			flash: flash({ time }) / 100,
			fade: Math.max(0, Math.min(1, remaining / 300_000)),
		};
	};
}

export async function openPhoto({
	file,
	profile,
	width,
	height,
	signal,
	values,
	assets,
	readFace,
}: Options) {
	const { animation, images, shaders } = assets;
	if (images.length !== 6 || shaders.length !== 8)
		throw new Error("Incomplete simulated photo layers.");
	const [blur = 1, range = 0, , texture = 1, speed, size = 0] = values;
	const [matte, radial, grid, box, ui, end, over, cut] = shaders;
	const graph = layerGraph({ width, height });
	const clip = photoClock({ animation, speed });
	let now = clip({ seconds: 0, duration: 0 });
	let sample: FacePropSample | null = null;
	const screen = { u_ScreenParams: screenParams({ width, height }) };
	// The capture camera stops while the focus boxes are hidden. The HUD remains live.
	const held = graph.stage({
		source: layerShader({
			body: "uniform sampler2D photo;void main(){pixel=texture(photo,vUv);}",
		}),
		inputs: {},
		uniforms: {},
		history: { photo: { cache: 0, age: 1 } },
		clock: () => [0, 0, Number(now.capture), 1],
	});
	const blend = ({ base, top }: { base: number; top: number }) =>
		graph.stage({
			source: fragment({ bytes: over }),
			inputs: { u_BaseTexure: base, u_SourceTexture: top },
			uniforms: { u_NeedBlend: 1, u_layerType: 0, u_BlendMode: 0 },
		});
	const backdrop = () => {
		const mask = graph.stage({
			source: fragment({ bytes: matte }),
			inputs: { u_albedo: -1 },
			uniforms: { ...screen, maskscale: 1 - 0.4 * range },
		});
		const softened =
			blur === 0
				? held
				: graph.stage({
						source: fragment({ bytes: radial }),
						inputs: { u_inputTexture: held },
						uniforms: {
							u_inverseGammaCorrection: 0,
							u_gamma: 2.2,
							u_intensity: (42 * blur) / 200,
							u_blurType: 0,
							u_center: [0.5, 0.5],
							u_quality: 50,
							u_sampleScale: 15,
							u_sampleBias: 20,
							u_weightDecay: 1,
							u_normalizationSample: 50,
							u_dither: 0,
							u_borderType: 0,
							u_blurAlpha: 1,
						},
					});
		const edges = graph.stage({
			source: fragment({ bytes: cut }),
			inputs: { u_InputTexture: softened, u_MaskTexture: mask },
			uniforms: { u_MatteMode: 3 },
		});
		return blend({ base: held, top: edges });
	};
	const base = backdrop();
	const view =
		texture === 0
			? base
			: graph.stage({
					source: fragment({ bytes: grid }),
					inputs: {
						_one_one: -2,
						_four_three: -3,
						_three_four: -4,
						_inputTex: base,
					},
					uniforms: { ...screen, _Alpha: texture, scaletex: 1 + size * 0.5 },
				});
	const focus = graph.stage({
		source: fragment({ bytes: box }),
		inputs: { _inputTex: -6 },
		uniforms: screen,
	});
	const squares = [false, true].map((second) =>
		graph.place({
			layer: focus,
			pose: () => ({
				...focusSquare({
					sample: second ? sample?.secondary : sample,
					width,
					height,
				}),
				opacity: now.opacity,
			}),
		})
	);
	// The numeric overlay ignores intensity and texture in the authored shader.
	const layer = graph.stage({
		source: fragment({ bytes: ui }),
		inputs: { _inputTex: -5, _lastTex: squares[0], _lastTex_2: squares[1] },
		uniforms: screen,
	});
	const panel = blend({ base: view, top: layer });
	const solid = graph.stage({
		source: layerShader({ body: "void main(){pixel=vec4(qClock.x);}" }),
		inputs: {},
		uniforms: {},
		clock: () => [now.flash],
	});
	const exposed = blend({ base: panel, top: solid });
	graph.stage({
		source: fragment({ bytes: end, replace: { all_Alpha: "qClock.x" } }),
		inputs: { _inputTex: exposed, _sourceTxe: 0 },
		uniforms: {},
		clock: () => [now.fade],
	});
	compositeLastLayer({ graph });
	const textures = profile.images.map(({ width, height }) => ({
		width,
		height,
	}));
	const pixels = await Promise.all(
		images.map((png, i) => {
			const decode = i === 0 ? decodeViewfinder : decodeLayerPng;
			return decode({ png, ...textures[i], signal });
		})
	);
	let previous = -1;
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
			history: [{ source: 0, depth: 1, stride: 1, indexed: true }],
		},
		prepare: async ({ input, seconds, duration }) => {
			sample = await readFace({ input, seconds });
			signal.throwIfAborted();
			now = clip({ seconds, duration });
			const carry = Number(previous >= 0 && seconds >= previous);
			previous = seconds;
			return [
				graph.timing({ time: seconds, seconds, duration }),
				Buffer.of(carry),
			];
		},
	});
}
