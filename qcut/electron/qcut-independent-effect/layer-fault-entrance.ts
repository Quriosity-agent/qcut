import type { SequencePlan } from "./layer-sequenced.js";
import { layerAnimation } from "./layer-animation.js";
import { layerSpeed } from "./layer-session.js";
import type { FrameTime } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";

export function faultTiming({
	animation,
	speed,
}: {
	animation?: Buffer | null;
	speed?: number;
}) {
	const read = layerAnimation({ animation });
	const rate = layerSpeed({ speed });
	function at({ seconds, duration }: FrameTime) {
		const us = Math.round(seconds * 1e6);
		return {
			time: ((us / 1e6) * rate) % 2,
			fade: Math.max(
				0,
				Math.min(1, (Math.max(3e6, Math.round(duration * 1e6)) - us) / 5e5)
			),
		};
	}
	const track = read({
		name: "LumiAnimSeqLoadAndCrop_4749-effect0#seqTime#number",
	});
	function images(f: FrameTime) {
		// All five strips have identical authored easing. Only the matte wraps within the two-second composition.
		const index = Math.floor(track(at(f)) * 30);
		return [index, index, index, index, index % 21];
	}
	const active = (f: FrameTime) => {
		const { time } = at(f);
		return time >= 0.4 && time <= 1.24;
	};
	return { at, read, images, active };
}

export function faultEntrance(plan: SequencePlan) {
	const {
		width,
		height,
		graph,
		values: [sharp = 0, chromatic, intensity, speed],
		animation,
		stages: [
			,
			strip,
			displacement,
			blur,
			sharpen,
			fringe,
			blend,
			emboss,
			project,
			matte,
		],
	} = plan;
	const { at, read, images, active } = faultTiming({ animation, speed });
	const screen = screenParams({ width, height });
	const gain = intensity === undefined ? 1 : 3 * intensity;
	// Static maps have already been flipped by the material loader. The five PNG streams have top-left origins.
	const still = fragment({ bytes: strip });
	const animated = still.replace(
		"getVideoColor(uv);",
		"getVideoColor(vec2(uv.x,1.-uv.y));"
	);
	function load({ texture }: { texture: number }) {
		const size = texture >= -2 ? 512 : 360;
		return graph.stage({
			source: texture <= -4 ? animated : still,
			inputs: { u_inputTexture: 0, u_seqTexture: texture },
			uniforms: {
				u_convertAlpha: 0,
				u_cropType: 2,
				u_scale: [1, 1],
				u_seqTexSize: [size, size],
				u_ScreenParams: screen,
				u_edgeType: texture === -8 || texture === -2 ? 0 : 1,
				u_opacity: 1,
			},
		});
	}
	function shift({
		layer,
		map,
		id,
		verticalMap = map,
		vertical = 0,
		channel = 1,
	}: {
		layer: number;
		map: number;
		id: string;
		verticalMap?: number;
		vertical?: number | "animated";
		channel?: number;
	}) {
		const prefix = "LumiDisplacementMap_" + id + "#";
		const x = read({ name: prefix + "horizontalIntensity#number" });
		const y =
			vertical === "animated"
				? read({ name: prefix + "verticalIntensity#number" })
				: () => vertical;
		return graph.stage({
			source: fragment({
				bytes: displacement,
				replace: {
					u_horizontalIntensity: "qClock.x",
					u_verticalIntensity: "qClock.y",
				},
			}),
			inputs: {
				u_InputTexture: layer,
				u_horizontalImage: map,
				u_verticalImage: verticalMap,
			},
			uniforms: {
				u_horizontalFlag: 1,
				u_verticalFlag: 1,
				u_horizontalType: 0,
				u_verticalType: channel,
				u_edgeType: 1,
				u_ScreenParams: screen,
			},
			clock: (f) => {
				const t = at(f);
				return [x(t) * gain * t.fade, y(t) * gain * t.fade];
			},
		});
	}
	function merge({
		bottom,
		top,
		mode,
	}: {
		bottom: number;
		top: number;
		mode: number;
	}) {
		return graph.stage({
			source: fragment({ bytes: blend }),
			inputs: { u_BaseTexure: bottom, u_SourceTexture: top },
			uniforms: { u_BlendMode: mode, u_NeedBlend: 1 },
		});
	}

	const one = shift({
		layer: 0,
		map: load({ texture: -1 }),
		id: "149-effect1",
	});
	const two = shift({
		layer: one,
		map: load({ texture: -4 }),
		id: "149-effect2",
		vertical: "animated",
	});
	const three = shift({
		layer: two,
		map: load({ texture: -5 }),
		id: "149-effect3",
		channel: 0,
	});
	const filtered = graph.stage({
		source: fragment({ bytes: blur }),
		inputs: { inputImageTexture: three },
		uniforms: { inputWidth: width, inputHeight: height },
	});
	const sharpLayer = graph.stage({
		source: fragment({ bytes: sharpen, replace: { strength: "qClock.x" } }),
		inputs: { inputImageTexture1: three, inputImageTexture2: filtered },
		uniforms: { inputScale: 1 },
		clock: (f) => [10 * sharp * at(f).fade],
	});
	const amount = read({ name: "StrongSharp_149-effect4#offset_x#number" });
	const color = graph.stage({
		source: fragment({ bytes: fringe, replace: { offset_x: "qClock.x" } }),
		inputs: { inputImageTexture: sharpLayer },
		uniforms: { offset_y: 0 },
		clock: (f) => {
			const t = at(f);
			return [
				(amount(t) - 0.5) *
					0.4 *
					t.fade *
					(chromatic === undefined ? 1 : 4.5 * chromatic),
			];
		},
	});
	const four = shift({
		layer: color,
		map: load({ texture: -6 }),
		id: "56-effect0",
	});
	const five = shift({
		layer: four,
		map: load({ texture: -7 }),
		id: "56-effect1",
		channel: 0,
		vertical: "animated",
	});
	const six = shift({
		layer: 0,
		map: load({ texture: -2 }),
		id: "104-effect0",
		vertical: -0.0046,
	});
	const seven = shift({
		layer: five,
		map: color,
		verticalMap: -3,
		id: "56-effect2",
		channel: 0,
	});
	const scene = merge({ bottom: six, top: seven, mode: 0 });
	const relief = read({ name: "Emboss_4556-effect1#relief#number" });
	const mask = graph.during({
		visible: active,
		render() {
			const bevel = graph.stage({
				source: fragment({ bytes: emboss, replace: { relief: "qClock.x" } }),
				inputs: { u_albedo: scene },
				uniforms: {
					u_ScreenParams: screen,
					direction: 0,
					contrast: 100,
					blendWithOriginal: 0,
				},
				clock: (f) => {
					const t = at(f);
					return [relief(t) * t.fade * gain];
				},
			});
			const moved = graph.stage({
				source: fragment({ bytes: project }),
				vertex: `#version 410 core
out vec2 vUv;
void main(){
 vUv=vec2(1-(gl_VertexID&1),gl_VertexID>>1);
 gl_Position=vec4(2.*vUv*vec2(16./9.,1.)-1.,0.,1.);
}`,
				inputs: { inputTex: bevel },
				uniforms: { alpha: 1, mirrorEdge: 0 },
			});
			return graph.stage({
				source: fragment({ bytes: matte }),
				inputs: { u_InputTexture: moved, u_MaskTexture: load({ texture: -8 }) },
				uniforms: { u_MatteMode: 3 },
			});
		},
	});
	graph.stage({
		source: fragment({ bytes: blend }).replace(
			"u_NeedBlend == 0",
			"qClock.x == 0."
		),
		inputs: { u_BaseTexure: scene, u_SourceTexture: mask },
		uniforms: { u_BlendMode: 8 },
		clock: (f) => [Number(active(f))],
	});
	return images;
}
