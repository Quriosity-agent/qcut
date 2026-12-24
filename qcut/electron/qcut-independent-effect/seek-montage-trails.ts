import { fragment, type Stage } from "./seek-graph.js";
import { sourceOverStage } from "./source-composite.js";
import type { MontageMaterial as Material } from "./seek-montage.js";
import { layerAnimation } from "./layer-animation.js";
export function lightTrails({
	values,
	width,
	height,
	shaders: [lut, blur, screen, noise, blend, lens],
	animation,
}: Material) {
	if (!animation) throw new Error("Missing light trail keyframes.");
	const channel = layerAnimation({
		animation: Buffer.from(
			animation.toString().replace("data.ae_attribute_3", "local ae_attribute")
		),
		trackTable: "ae_attribute",
	});
	const [number, intensity, color = 0, range, speed, blur34 = 1] = values;
	const tracks = [
		"ADBE_Position_0_0",
		"ADBE_Position_0_0",
		"ADBE_Scale_0_1",
		"ADBE_Scale_0_1",
		"ADBE_Geometry2_0003_0_0",
		"ADBE_Opacity_2_2",
		"ADBE_Opacity_0_0",
		"ADBE_Opacity_1_1",
		"screenRadial",
		"ADBE_Displacement_Map_0005_0_0",
		"ADBE_Brightness_&_Contrast_2_0001_0_1",
		"ADBE_Optics_Compensation_0001_0_2",
		"ADBE_Motion_Blur_0002_0_3",
	].map((name, i) => channel({ name, axis: i === 1 || i === 3 ? 1 : 0 }));
	const u_ScreenParams = [width, height, 1 / width, 1 / height];
	const blurAdjust = number === undefined ? 1 : number * 1.428;
	const passes: Stage[] = [];
	for (const i of [0, 1]) {
		passes.push({
			source: fragment({ bytes: lut }),
			inputs: { inputImageTexture: 0, filterTex: -1 - i },
			uniforms: {
				inputWidth: 720,
				inputHeight: 1280,
				iTime: 0,
				lightIns: i === 0 ? 1 : range === undefined ? 2.8 : 3 - 2 * range,
			},
		});
		passes.push({
			source: fragment({ bytes: blur }),
			inputs: { inputImageTexture: passes.length },
			uniforms: {
				u_ScreenParams,
				blurAdjust,
				blurSize: i === 0 ? 0.25 : 0.625,
			},
		});
		passes.push({
			source: fragment({
				bytes: screen,
				replace: { screenRadial: i === 0 ? "qExtra.z" : "1." },
			}),
			inputs: { inputImageTexture: passes.length },
			uniforms: { u_ScreenParams, blurAdjust, blurSize: i === 0 ? 1.5 : -0.6 },
		});
	}
	passes.push({
		source: fragment({ bytes: noise }),
		inputs: { inputImageTexture: 0 },
		uniforms: {
			u_ScreenParams,
			u_Cycle: 100,
			u_SubImpact: 0.6,
			u_Rotate: 0,
			u_SubScale: 0.56,
			u_SubRotate: 0,
			u_Complexity: 6,
			u_Contrast: 0.76,
			u_Evolution: 1.7,
			u_Brightness: 0,
			u_Scale: [0.051, 1],
			u_Offset: [0, 0],
			u_SubOffset: [0, 0],
		},
	});
	passes.push({
		source: fragment({
			bytes: blend,
			replace: {
				offsetX: "qClock.x",
				offsetY: "qClock.y",
				scaleX: "qClock.z",
				scaleY: "qClock.w",
				screenIns1: "qExtra.x",
				screenIns2: "qExtra.y",
				disPlacementIns: "qExtra.w",
			},
		}).replace("getBrightCol(col,brightness)", "getBrightCol(col,qDetail.x)"),
		inputs: { inputImageTexture: 0, screenTex1: 3, screenTex2: 6, noiseTex: 7 },
		uniforms: {
			u_ScreenParams,
			moveIns: intensity === undefined ? 1 : intensity * 1.2,
			hAdjust: color * 2,
		},
	});
	passes.push({
		source: fragment({ bytes: lens, replace: { u_Strength: "qDetail.y" } }),
		inputs: { inputImageTexture: 8 },
		uniforms: { u_ScreenParams },
	});
	for (const blurSize of [6.25, 0.625])
		passes.push({
			source: fragment({ bytes: blur, replace: { blurAdjust: "qDetail.z" } }),
			inputs: { inputImageTexture: passes.length },
			uniforms: { u_ScreenParams, blurSize },
		});
	passes.push(sourceOverStage({ layer: passes.length }));
	const clock = ({ seconds }: { seconds: number }) => {
		const time =
			((((Math.round(seconds * 1e6) / 1e6) *
				(speed === undefined ? 1 : 0.5 + speed * 1.5)) %
				2.501) /
				2.501) *
			62.5;
		const [
			x,
			y,
			sx,
			sy,
			stretch,
			a,
			b,
			c,
			r,
			disp,
			brightness,
			strength,
			motion,
		] = tracks.map((t) => t({ time }));
		return [
			x - 960,
			y - 960,
			sx / 100,
			(sy * stretch) / 1e4,
			a / 100,
			Math.max(b, c) / 100,
			r,
			disp,
			brightness / 600,
			strength,
			(motion / 100) * blur34,
			0,
		];
	};
	return { passes, clock, clockVectors: 3 as const };
}
