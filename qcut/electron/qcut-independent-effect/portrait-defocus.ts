import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";

export function defocusSettings({
	values,
}: {
	values: readonly (number | undefined)[];
}) {
	// Initial scene uniforms apply until a control is actually dispatched.
	const [blur = 0.8, number = 1, speed, soft = 1, light, filter = 1] = values;
	const samples = blur > 0.5 ? blur * 120 + 1 : 60;
	let radius = 1;
	// The vertex stage advances the spiral once per inclusive fragment tap.
	for (let i = 0; i < 200 && i <= samples; i++)
		radius = Math.fround(radius + Math.fround(1 / radius));
	return {
		radius,
		samples,
		amount: Math.min(blur, 0.5),
		spread: number < 0.005 && blur < 0.005 ? 0 : 0.6 * (1 - number),
		speed: speed === undefined ? 0.8 : 0.5 + speed * 1.5,
		soft: 1 - soft,
		threshold: light === undefined ? 0.7 : 1 - 1.25 * light,
		exposure: light ?? 0.4,
		gain: light ?? 4,
		filter,
	};
}

export function portraitDefocusGraph({
	width,
	height,
	shaders,
	values,
}: {
	width: number;
	height: number;
	shaders: readonly Buffer[];
	values: readonly (number | undefined)[];
}) {
	const [
		x,
		y,
		bokeh,
		lut,
		threshold,
		glowX,
		glowY,
		softX,
		softY,
		combine,
		alpha,
	] = shaders;
	const graph = layerGraph({ width, height });
	const control = defocusSettings({ values });
	const unit = Math.min(width, height) / 720;
	const blur = {
		inputWidth: Math.floor(width / unit),
		inputHeight: Math.floor(height / unit),
		blurSize: control.spread,
	};
	const blurred = graph.stage({
		source: fragment({ bytes: x }),
		inputs: { inputImageTexture: 0 },
		uniforms: blur,
	});
	const masked = graph.stage({
		source: fragment({ bytes: y }),
		inputs: { inputImageTexture: blurred, oriTex: 0, mattingTex: -1 },
		uniforms: blur,
	});
	const focus = graph.stage({
		source: fragment({ bytes: bokeh, replace: { u_time: "qClock.x" } }).replace(
			"varying float lastR;",
			"uniform float lastR;"
		),
		inputs: { inputImageTexture: masked, mattingTex: -1 },
		uniforms: {
			lastR: control.radius,
			mysize: control.samples,
			blurSize: control.amount,
			ins: 0.07,
			iResolution: [width / unit / 2, height / unit / 2],
		},
		clock: ({ seconds }) => [
			Math.min(1, (seekSeconds({ seconds }) * control.speed) / 2),
		],
	});
	const grade = graph.stage({
		source: fragment({ bytes: lut }),
		inputs: { inputImageTexture: focus, inputImageTexture2: -2 },
		uniforms: { uniAlpha: control.filter },
	});
	const lights = graph.stage({
		source: fragment({ bytes: threshold }),
		inputs: { u_albedo: grade },
		uniforms: { threshold1: control.threshold },
	});
	const size = { inputWidth: 720, inputHeight: 1280, blurSize: 3 };
	const stripe = graph.stage({
		source: fragment({ bytes: glowX }),
		inputs: { inputImageTexture: lights },
		uniforms: size,
	});
	const glow = graph.stage({
		source: fragment({ bytes: glowY }),
		inputs: { inputImageTexture: stripe, u_albedo: grade, oriTexture: focus },
		uniforms: {
			...size,
			intensity: control.gain,
			lightIns: 1 + control.exposure,
		},
	});
	let soft = glow;
	for (const bytes of [softX, softY]) {
		soft = graph.stage({
			source: fragment({ bytes }),
			width: 320,
			height: 480,
			inputs: { inputImageTexture: soft },
			uniforms: { blurSize: 1 },
		});
	}
	const final = graph.stage({
		source: fragment({ bytes: combine }),
		inputs: { inputImageTexture: glow, blurImageTexture: soft },
		uniforms: { soft: control.soft },
	});
	graph.stage({
		source: fragment({ bytes: alpha }),
		inputs: { u_InputTex: glow, u_OutputTex: final },
		uniforms: {},
	});
	return graph;
}
