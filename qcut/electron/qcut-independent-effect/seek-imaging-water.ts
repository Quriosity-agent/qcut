import { animated, stages, type GraphInputs } from "./seek-imaging-stages.js";
export function ripple({
	width,
	height,
	values,
	shaders,
	animation,
}: GraphInputs) {
	const [luminance = 1, rate, direction = 0.33, chroma, lens = 1, blur] =
		values;
	const channel = animated({ animation });
	const softness = channel({ name: "ADBE_Gaussian_Blur_2_0001_0_0" });
	const rgb = channel({ name: "S_DistortRGB_0050_0_1" });
	const turbulent = channel({ name: "ADBE_Turbulent_Displace_0002_0_0" });
	const circle = channel({ name: "ADBE_Scale_0_0" });
	const scale = channel({ name: "ADBE_Scale_0_1" });
	const radius = channel({ name: "CC_Lens_0002_0_0" });
	const optics = channel({ name: "ADBE_Optics_Compensation_0001_0_1" });
	const size = channel({ name: "water_Size" });
	const aspect = Math.max(width, height) / Math.min(width, height);
	const ringScale = Math.sqrt(1 + Math.max(aspect, 1.4) ** 2) / 2.0397;
	const ringRate = 0.9 * (1 - (0.25 * Math.max(16 / 9 - aspect, 0)) / 0.778);
	const speed = rate === undefined ? 1 : 0.5 + 1.5 * rate;
	const separation = chroma === undefined ? 1 : 0.5 + 1.5 * chroma;
	const clock = ({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
	}) => {
		const elapsed = Math.min(
			1,
			(speed * Math.round(seconds * 1e6)) / 1e6 / Math.max(duration, 3)
		);
		const progress = direction > 0.5 ? 1 - elapsed : elapsed;
		const f = { frame: progress * 25 };
		const sdf =
			size({ frame: f.frame * ringRate }) /
			(52 - 5 * Math.max(2 * progress - 1, 0));
		const t = Math.min(1, progress / 0.3);
		return [
			(1.4375 * softness(f)) / 55,
			(rgb(f) / 0.21) * separation,
			(turbulent(f) / 329) * 8 * separation,
			circle(f) / 104,
			scale(f) / 100,
			radius(f) * (2 - lens),
			100 * Math.max(1 - 1.3 * progress, 0),
			optics(f) / 1.3,
			sdf * ringScale,
			Math.sqrt(Math.max(0, sdf)),
			Math.max(0, 1 - 3 * progress) * luminance,
			t * t * (3 - 2 * t) * (blur === undefined ? 1 : blur * 2),
		];
	};
	const { passes, stage } = stages({ width, height, shaders });
	const first = stage({
		index: 14,
		inputs: { inputImageTexture: 0 },
		uniforms: { glitchIns: 20 },
		replace: { uIns: "qClock.y" },
	});
	const gaussian = ({
		index,
		inputImageTexture,
		blurSize,
	}: {
		index: number;
		inputImageTexture: number;
		blurSize?: number;
	}) =>
		stage({
			index,
			reduced: true,
			inputs: { inputImageTexture },
			...(blurSize
				? { uniforms: { blurSize } }
				: { replace: { blurSize: "qClock.x" } }),
		});
	const y = gaussian({ index: 1, inputImageTexture: first });
	const blurMap = gaussian({ index: 13, inputImageTexture: y });
	// The displacement gradient is encoded across all four channels of the reduced map.
	const gray = gaussian({ index: 2, inputImageTexture: first, blurSize: 1 });
	const h = gaussian({ index: 11, inputImageTexture: gray, blurSize: 1 });
	const v = gaussian({ index: 5, inputImageTexture: h, blurSize: 15 });
	const grayMap = gaussian({ index: 9, inputImageTexture: v, blurSize: 15 });
	const split = stage({
		index: 3,
		inputs: { inputImageTexture: first, blurImageTexture: grayMap },
		uniforms: { rIns: 0.5, gIns: 0.75, bIns: 1, allIns: 7 },
		replace: { uIns: "qClock.y", circleSizeIns: "qClock.w" },
	});
	const noise = stage({
		index: 6,
		inputs: { inputImageTexture: split, blurImageTexture: blurMap },
		uniforms: { noiseIns: 329.2, noiseSize: 60 },
		replace: { uIns: "qClock.z", circleSizeIns: "qClock.w" },
	});
	const zoom = stage({
		index: 15,
		inputs: { inputImageTexture: noise },
		replace: { scale: "qExtra.x" },
	});
	const corrected = stage({
		index: 12,
		inputs: { u_Albedo: zoom },
		replace: { u_Strength: "qExtra.w" },
	});
	const image = stage({
		index: 10,
		inputs: { u_InputTex: corrected },
		uniforms: { u_Center: [0.5, 0.5] },
		replace: { u_Radius: "qExtra.y", u_Convergence: "qExtra.z" },
	});
	const ring = { R: 0.2, smoothSize: 0.199, darkSize: 0.02 };
	const mask = stage({
		index: 7,
		reduced: true,
		inputs: { inputImageTexture: image },
		uniforms: ring,
		replace: { sdfSize1: "qDetail.x" },
	});
	const masked = ({
		index,
		inputImageTexture,
	}: {
		index: number;
		inputImageTexture: number;
	}) =>
		stage({
			index,
			reduced: true,
			inputs: { inputImageTexture, sdfTex: mask },
			uniforms: { blurSize: 1 },
			replace: { u_ins: "qDetail.w" },
		});
	const vertical = masked({ index: 4, inputImageTexture: image });
	const softened = masked({ index: 0, inputImageTexture: vertical });
	stage({
		index: 8,
		inputs: {
			inputImageTexture: image,
			sdfInput: mask,
			blurImageTexture: softened,
			filterTex: -1,
		},
		uniforms: { ...ring, distortIns: 30 },
		replace: {
			sdfSize1: "qDetail.x",
			sdfSize: "qDetail.y",
			filterIns: "qDetail.z",
		},
	});
	return { passes, clock };
}
export function swirl({
	width,
	height,
	values,
	shaders,
	animation,
}: GraphInputs) {
	const [glitch = 0.5, distortion = 0.5, rate, size, blur = 0.5, filter = 1] =
		values;
	const channel = animated({ animation });
	const x = channel({ name: "ADBE_Position_0_0" });
	const y = channel({ name: "ADBE_Position_0_0", axis: 1 });
	const angle = channel({ name: "ADBE_Rotate_Z_0_1" });
	const amplitude = channel({ name: "ADBE_Geometry2_0004_0_0" });
	const opacity = channel({ name: "ADBE_Geometry2_0008_0_1" });
	const optics = channel({ name: "ADBE_Optics_Compensation_0001_0_2" });
	const screen = channel({ name: "ADBE_Scale_0_4" });
	const shift = channel({ name: "ADBE_Position_0_3" });
	const overlay = channel({ name: "ADBE_Scale_0_5" });
	const mix = channel({ name: "ADBE_Opacity_0_2" });
	const spiral = channel({ name: "BCC3Spiral_Blur_0806_0_1" });
	const speed = rate === undefined ? 1 : 0.5 + 1.5 * rate;
	const clock = ({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
	}) => {
		const length = Math.max(3, duration);
		const time =
			0.3 +
			(0.7 * Math.min(length, (speed * Math.round(seconds * 1e6)) / 1e6)) /
				(length + 0.0001);
		const f = { frame: time * 89 };
		return [
			x(f) - 494.872295578,
			y(f) - 498.19755367,
			((angle(f) + 0.740658) / 180) * Math.PI,
			time,
			amplitude(f) / 100,
			opacity(f) / 200,
			optics(f) * 0.5,
			screen(f) / 100,
			shift(f) - 500,
			overlay(f) / 100,
			mix(f) / 100,
			spiral(f) / 100,
		];
	};
	const { passes, stage } = stages({ width, height, shaders });
	const base = stage({
		index: 9,
		inputs: { inputImageTexture: 0, myTex: 0 },
		replace: { moveX: "qClock.x", moveY: "qClock.y", rotAngle: "qClock.z" },
	});
	const pre = stage({
		index: 0,
		inputs: { inputImageTexture: 0, myTex: -1, darkFilter: -2 },
	});
	const angles = { angleR: 0.5, angleG: 1.2, angleB: 2.4 };
	const start = stage({
		index: 11,
		inputs: { inputImageTexture: pre },
		uniforms: {
			...angles,
			blurSize: 10,
			moveR: [0.5, 4.5],
			moveB: [-45.5, 16.1],
			moveG: [-25.9, -11.3],
		},
		reduced: true,
	});
	const middle = stage({
		index: 2,
		inputs: { inputImageTexture: start },
		uniforms: { ...angles, blurSize: 1.2 },
		reduced: true,
	});
	const twitch = stage({
		index: 10,
		inputs: { inputImageTexture: middle },
		uniforms: { ...angles, blurSize: 1 },
		reduced: true,
	});
	const optical = stage({
		index: 8,
		inputs: { u_Albedo: twitch },
		uniforms: { rotBlurIns: 1 },
		replace: { u_Strength: "qExtra.z" },
		reduced: true,
	});
	const radius = stage({
		index: 3,
		inputs: { inputImageTexture: optical },
		uniforms: { blurSize: 0.15 },
	});
	const turbulence = stage({
		index: 1,
		inputs: { twitchTex: radius, filterTex: -4 },
		replace: { iTime: "qClock.w" },
		reduced: true,
	});
	const blended = stage({
		index: 5,
		inputs: {
			inputImageTexture: base,
			opticalTex: turbulence,
			twitchTex: turbulence,
		},
		replace: {
			size: "qExtra.x",
			normalIns: "qExtra.y",
			screenSize: "qExtra.w",
			screenMoveX: "qDetail.x",
			overlaySize: "qDetail.y",
		},
	});
	const lens = stage({
		index: 8,
		inputs: { u_Albedo: blended },
		uniforms: { u_Strength: 30 },
		replace: { rotBlurIns: "sqrt(qDetail.w)*1.2" },
	});
	const spin = { rotMixIns: "qDetail.z", rotBlurIns: "qDetail.w" };
	const adjust_size = size === undefined ? 1.5 : 0.5 + 1.5 * size;
	const settings = { adjust_size, adjust_blur: 0.5 + blur };
	const rotate = ({
		inputImageTexture,
		rotAngle,
	}: {
		inputImageTexture: number;
		rotAngle: number;
	}) =>
		stage({
			index: 7,
			inputs: { inputImageTexture },
			uniforms: { rotAngle, blurSize: 0.4, ...settings },
			replace: spin,
		});
	const turn = rotate({ inputImageTexture: lens, rotAngle: 0.015 });
	const second = rotate({ inputImageTexture: turn, rotAngle: 0.02 });
	const timed = { ...spin, iTime: "qClock.w" };
	const split = stage({
		index: 6,
		inputs: { inputImageTexture: second },
		uniforms: {
			rotAngle: 0.1,
			blurSize: 0.105,
			adjust_size,
			adjust_glitch: 2 * glitch,
			adjust_distor: 2 * distortion,
		},
		replace: timed,
	});
	stage({
		index: 4,
		inputs: { inputImageTexture: split, mixResultTex: blended, myfilter: -3 },
		uniforms: {
			rotAngle: 0.002,
			blurSize: 0.1,
			filterHow: filter,
			...settings,
		},
		replace: timed,
	});
	return { passes, clock };
}
