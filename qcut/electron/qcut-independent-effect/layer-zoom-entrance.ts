import type { SequencePlan } from "./layer-sequenced.js";
import { layerAnimation } from "./layer-animation.js";
import { layerSpeed } from "./layer-session.js";
import { zoomCamera } from "./layer-zoom-camera.js";
import type { FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { roundLattice, turbulenceUniforms } from "./seek-turbulence.js";
import { inkSpacing } from "./layer-veil.js";

export function openingClock({ speed }: { speed?: number }) {
	const rate = layerSpeed({ speed });
	let entry: number | undefined;
	let last: FrameTime | undefined;

	return (frame: FrameTime) => {
		const us = Math.round(frame.seconds * 1e6);
		const time = (us / 1e6) * rate + 0.033333;
		const release = Math.max(
			0,
			Math.min(
				1,
				(Math.max(3e6, Math.round(frame.duration * 1e6)) - us) / 350000
			)
		);
		const tick = Math.min(10, Math.max(0, Math.floor(time * 30 - 40)));
		if (
			release === 1 ||
			!last ||
			last.duration !== frame.duration ||
			frame.seconds < last.seconds
		)
			entry = undefined;
		last = frame;
		let index = tick;
		if (release < 1) {
			// The first tick in the final 350 ms picks the starting frame of the closing matte.
			entry ??= tick;
			const offset = entry === 10 ? 0 : 8 - entry;
			index =
				entry === 0
					? 0
					: Math.min(18, Math.floor((1 - release) * 10) + 11 + offset);
		}
		return { time, release, index };
	};
}

export function zoomEntrance(plan: SequencePlan) {
	const {
		width,
		height,
		graph,
		animation,
		stages: [
			noise,
			displace,
			motion,
			x,
			y,
			light,
			smearA,
			smearB,
			star,
			overlay,
			manager,
		],
		values: [speed, size = 0.5, intensity, luminance, opacity = 1, blur],
	} = plan;
	const gain = intensity === undefined ? 1 : intensity * 1.43;
	const brightness = luminance === undefined ? 1 : luminance * 1.43;
	const softness = blur === undefined ? 1 : blur * 1.66;
	const read = layerAnimation({ animation });
	const at = openingClock({ speed });
	const screen = screenParams({ width, height });
	const w = Math.max(1, Math.floor(width / 4)),
		h = Math.max(1, Math.floor(height / 4));
	const cloud = turbulenceUniforms({ scale: 3, tile: 2 });
	const contrast = read({
		name: "TurbulenceDisplacement_119-effect0#size#number",
	});
	const evolution = read({
		name: "TurbulenceDisplacement_119-effect0#evolution#number",
	});

	const map = graph.stage({
		width: w,
		height: h,
		source: roundLattice({
			source: fragment({ bytes: noise, replace: { u_Evolution: "qClock.x" } }),
		}),
		inputs: {},
		uniforms: {
			...cloud,
			u_Cycle: 300,
			u_ScreenParams: screenParams({ width: w, height: h }),
		},
		clock: (f) => {
			const t = at(f);
			return [Math.abs(evolution(t) * t.release) / 120];
		},
	});
	const image = graph.stage({
		source: fragment({ bytes: displace, replace: { u_Contrast: "qClock.x" } }),
		inputs: { inputImageTexture: 0, noiseTexture: map },
		uniforms: { ...cloud, u_ScreenParams: screen },
		clock: (f) => {
			const t = at(f);
			return [contrast(t) * t.release];
		},
	});
	let layer = zoomCamera({
		graph,
		bytes: motion,
		layer: image,
		read,
		width,
		height,
		strength: gain,
		at,
	});

	const amount = read({ name: "LuaGaussianBlur_64-effect0#intensity#number" });
	const spacing = inkSpacing({ width, height });
	for (const axis of ["X", "Y"]) {
		const step = axis === "X" ? spacing.x : spacing.y;
		const stretch = read({
			name:
				"LuaGaussianBlur_64-effect0#" +
				(axis === "X" ? "horizontal" : "vertical") +
				"Strength#number",
		});
		layer = graph.stage({
			source: fragment({
				bytes: axis === "X" ? x : y,
				replace: {
					["u_sample" + axis]: "qClock.x",
					["u_sigma" + axis]: "qClock.y",
				},
			}),
			inputs: { u_inputTexture: layer },
			uniforms: {
				u_borderType: 0,
				u_gamma: 2.2,
				u_blurAlpha: 1,
				u_inverseGammaCorrection: 1,
				["u_step" + axis]: step,
			},
			clock: (f) => {
				const t = at(f);
				const taps =
					Math.min(100, amount(t) * softness) * t.release * stretch(t);
				return [taps, (taps * step) / 2.5];
			},
		});
	}

	const exposure = read({ name: "LuaExposure_65-effect0#exposure#number" });
	layer = graph.stage({
		source: fragment({
			bytes: light,
			replace: {
				u_redExposure: "qClock.x",
				u_greenExposure: "qClock.x",
				u_blueExposure: "qClock.x",
			},
		}),
		inputs: { u_inputTexture: layer },
		uniforms: {
			u_gamma: 2.2,
			u_noUseLinearLight: 0,
			u_redGrayscaleCorrection: 1,
			u_blueGrayscaleCorrection: 1,
			u_greenGrayscaleCorrection: 1,
		},
		clock: (f) => {
			const t = at(f);
			return [exposure(t) * brightness * t.release];
		},
	});
	// Only the aperture uses the manager’s 67-frame composition clock.
	const aperture = layerAnimation({
		animation: manager,
		trackTable: "ae_attribute",
		subdivisions: 14,
		endpointsOnly: true,
	})({ name: "ADBE_IE_ece9887f665082b608c23d8-0001_0_0" });
	function radius(f: FrameTime) {
		const t = at(f);
		const normalized =
			(aperture({ time: (t.time * 67.000068) / 3 }) * size * 2 * t.release) /
			79;
		return { normalized, falloff: normalized ** 0.35 };
	}
	for (const bytes of [smearB, smearA]) {
		layer = graph.stage({
			source: fragment({ bytes, replace: { u_Sample: "qClock.x" } }),
			inputs: { inputImageTexture: layer },
			uniforms: { u_ScreenParams: screen },
			clock: (f) => [15.4 * radius(f).falloff],
		});
	}
	const polygon = fragment({
		bytes: star,
		replace: {
			intensity: "qClock.x",
			u_ScreenParams: "vec4(qExtra.zw,1.+1./qExtra.zw)",
		},
	})
		.replace("posVec[0])", "getPos(0))")
		.replace("uv0,blurSize,", "uv0,qClock.y,")
		.replace(
			/uniform vec2 posVec\[10\];[\s\S]*?mat2 rot2/,
			`
 vec2 getPos(int corner){float a=6.283*float(corner%5)/5.;return vec2(-sin(a),cos(a))*11.;}
 mat2 rot2`
		);
	layer = graph.stage({
		clockSize: true,
		source: polygon,
		inputs: { inputImageTexture: layer },
		uniforms: { u_lineNum: 5, quality: 0, regionIns: 1, lightIns: 1 },
		clock: (f) => {
			const { normalized, falloff } = radius(f);
			const scale = 1 - 0.7 * falloff;
			return [
				falloff,
				5.25 * normalized,
				0,
				0,
				0,
				0,
				Math.max(1, Math.floor(width * scale)),
				Math.max(1, Math.floor(height * scale)),
			];
		},
	});

	const source = fragment({ bytes: overlay })
		.replace("void main()", "uniform sampler2D qClosing;\nvoid main()")
		.replace(
			"vec4 aniseqCol = texture2D(_MainTex,",
			"vec4 aniseqCol = qClock.x>0. ? texture(qClosing,vec2(uv0.x,1.-uv0.y)) : texture2D(_MainTex,"
		);
	if (
		!source.includes("texture(qClosing,") ||
		!polygon.includes("getPos(int corner)")
	)
		throw new Error("Invalid zoom aperture material.");
	graph.stage({
		source,
		inputs: { u_albedo: layer, _MainTex: -1, qClosing: -2 },
		uniforms: { seqAlpha: opacity },
		clock: (f) => [Number(at(f).index > 10)],
	});
	return (f: FrameTime) => {
		const { index } = at(f);
		return [Math.min(10, index), Math.max(0, index - 11)];
	};
}
