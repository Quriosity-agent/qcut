import { attributeChannels } from "./ae-attributes.js";
import { stages, type GraphInputs } from "./seek-imaging-stages.js";

export function cornerZoom({
	width,
	height,
	shaders,
	animation,
	values,
}: GraphInputs) {
	const [intensity = 1, distortion = 1, blur = 0.5, x = 0.2, y = 0] = values;
	const { channel, at } = attributeChannels({ animation });
	const upper = channel({ name: "ADBE_IE_c252dda59e6a41e66335bc0_0002_0_0" });
	const lower = channel({
		name: "ADBE_IE_c252dda59e6a41e66335bc0_0003_0_1",
		axis: 1,
	});
	const posX = channel({ name: "ADBE_Geometry2_0002_0_2" });
	const posY = channel({ name: "ADBE_Geometry2_0002_0_2", axis: 1 });
	const zoom = channel({ name: "ADBE_Geometry2_0003_0_3" });
	const rotation = channel({ name: "ADBE_Geometry2_0007_0_4" });
	const front = channel({ name: "ADBE_Optics_Compensation_0001_0_5" });
	const rear = channel({ name: "ADBE_Optics_Compensation_0001_0_6" });
	const exposure = channel({
		name: "ADBE_IE_5a1ff1b7caffac514aaba44_0001_0_7",
	});
	const radius = channel({ name: "ADBE_IE_f27e10b94d011bf31c57ec1_0002_0_8" });
	const stretch = channel({ name: "ADBE_Scale_0_9" });
	const { stage, passes } = stages({ width, height, shaders });
	const pin = stage({
		index: 0,
		inputs: { u_InputTex: 0 },
		uniforms: { u_DownRightVertex: [1, 0], u_UpLeftVertex: [0, 1] },
		replace: {
			u_DownLeftVertex: "vec2(0.,qClock.x)",
			u_UpRightVertex: "vec2(qClock.y,1.)",
		},
	});
	passes[0].source = passes[0].source.replace(
		/varying\s+vec3\s+uv0\s*;/,
		"\n#define uv0 vec3(vUv,1.)\n"
	);
	const transformed = stage({
		index: 1,
		inputs: { inputTex: pin },
		replace: { pos: "qClock.zw", rot: "qExtra.x", scale: "qExtra.yy" },
	});
	const lens = stage({
		index: 2,
		inputs: { u_Albedo: transformed },
		uniforms: { optical_center: [x, 1 - y] },
		replace: {
			u_Strength1: "qExtra.z",
			u_Strength2: "qExtra.w",
			exposure_intensity: "qDetail.x",
		},
	});
	const soften = ({
		index,
		input,
		angle,
	}: {
		index: number;
		input: number;
		angle: number;
	}) =>
		stage({
			index,
			inputs: { u_InputTex: input },
			uniforms: { u_Angle: angle, u_Steps: 1 },
			replace: { u_Strength: "qDetail.y" },
		});
	const horizontal = soften({ index: 3, input: lens, angle: 0 });
	const vertical = soften({ index: 4, input: horizontal, angle: 90 });
	stage({
		index: 5,
		inputs: { inputTex: vertical },
		replace: { scale: "vec2(qDetail.z,1.)" },
	});
	const power = 0.5 + 0.5 * Math.fround(distortion);
	const clock = ({
		seconds,
		duration,
	}: {
		seconds: number;
		duration: number;
	}) => {
		// The host clamps the absolute clip end to three seconds, including its 200ms lead-in.
		const span = Math.max(2.8, Math.round(duration * 1e6) / 1e6) + 0.001;
		const t = Math.round(seconds * 1e6) / 1e6;
		const f = at({ progress: 0.2 + (0.8 * (t % span)) / span });
		return [
			1 - lower(f) / 1920,
			upper(f) / 1080,
			posX(f) / 1080 - 0.5,
			posY(f) / 1920 - 0.5,
			rotation(f),
			zoom(f) * 0.01,
			front(f) * power,
			rear(f) * power,
			exposure(f) * Math.fround(intensity),
			Math.floor(Math.max(0, radius(f) * 2 * Math.fround(blur))),
			stretch(f) * 0.01,
		];
	};
	return { passes, clock };
}
