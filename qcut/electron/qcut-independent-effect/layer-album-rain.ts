import { layerAnimation } from "./layer-animation.js";
import { fragment } from "./seek-graph.js";
import { layerShader } from "./layer-composition.js";
import type { AlbumPlan } from "./layer-album.js";
export function silverRain(plan: AlbumPlan) {
	const { width, height, graph, stages } = plan;
	const track = layerAnimation(plan);
	const u_ScreenParams = [width, height, 1 + 1 / width, 1 + 1 / height];
	const w = Math.max(Math.floor(width * 0.2), 1),
		h = Math.max(Math.floor(height * 0.2), 1);
	const pose = { scale: 1.14, angle: 0.0263261478 };
	function streaks({ id }: { id: 139 | 172 }) {
		const channel = (key: string) =>
			track({
				name: "LumiTurbulentSpectrum_" + id + "-effect0#" + key + "#number",
			});
		const complexity = channel("complexity"),
			evolution = channel("evolution"),
			offset = channel("offset_y"),
			scale = channel("scale_y"),
			contrast = channel("contrast"),
			impact = channel("sub_impact");
		const source = graph.stage({
			source: fragment({
				bytes: stages[0],
				replace: {
					u_Complexity: "qClock.x",
					u_Evolution: "qClock.y",
					u_Offset: "vec2(.42,qClock.z)",
					u_Scale: "vec2(.05,qClock.w)",
					u_Contrast: "qExtra.x",
					u_SubImpact: "qExtra.y",
				},
			}),
			inputs: {},
			uniforms: {
				u_ScreenParams,
				u_Brightness: 0.147982063,
				u_Cycle: 276,
				u_Rotate: 55,
				u_SubRotate: 47,
				u_SubScale: 0.634,
				u_SubOffset: [0.77, 1],
			},
			clock: (f) => [
				10 * complexity(f),
				Math.abs(evolution(f)) / 120,
				offset(f),
				10 * scale(f),
				contrast(f),
				impact(f),
			],
		});
		const mask = graph.place({ layer: source, pose });
		let blurred = graph.stage({
			source: fragment({ bytes: stages[1] }),
			inputs: { u_inputTexture: source },
			uniforms: { u_glowColors: 0, u_threshold: 0.6 },
		});
		for (const [bytes, key] of [
			[stages[2], "u_horzR"],
			[stages[3], "u_vertR"],
		] as const) {
			blurred = graph.stage({
				width: w,
				height: h,
				source: fragment({ bytes }),
				inputs: { u_inputTexture: blurred },
				uniforms: {
					u_sigma: 4,
					[key]: 50,
					u_ScreenParams: [w, h, 1 + 1 / w, 1 + 1 / h],
				},
			});
		}
		const light = graph.stage({
			source: fragment({ bytes: stages[4] }),
			inputs: { u_inputTexture: source, u_blurTexture: blurred },
			uniforms: { u_glowColors: 0, u_show: 0, u_intensity: 1, u_blendMode: 0 },
		});
		const top = graph.place({ layer: light, pose });
		return graph.stage({
			source: layerShader({
				body: "uniform sampler2D original,matte; void main(){pixel=texture(original,vUv)*(1.-texture(matte,vUv).r);}",
			}),
			inputs: { original: top, matte: mask },
			uniforms: {},
		});
	}
	const first = streaks({ id: 172 }),
		second = streaks({ id: 139 });
	const fade = track({ name: "LumiLayer_209-trs-blend#opacity#number" }),
		level = track({ name: "LumiLayer_220-trs-blend#opacity#number" });
	const rain = graph.stage({
		source: layerShader({
			body: "uniform sampler2D early,late;void main(){vec4 a=texture(late,vUv)*qClock.y;pixel=a+texture(early,vUv)*qClock.x*(1.-a.a);}",
		}),
		inputs: { early: first, late: second },
		uniforms: {},
		clock: (f) => [
			f.time <= 2.208333 ? 1 : 0,
			f.time >= 1.125 ? fade(f) * 0.01 : 0,
		],
	});
	graph.blend({
		foreground: rain,
		background: 0,
		opacity: (f) => 0.01 * level(f),
	});
}
