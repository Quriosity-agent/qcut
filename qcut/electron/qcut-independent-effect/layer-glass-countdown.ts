import { orbitLens, orbitSource, orbitBindings } from "./layer-orbit.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import {
	openLayerSession,
	imageIndex,
	type LayerSession,
} from "./layer-session.js";
import { gaussianPass } from "./layer-blur.js";
import { fragment, materialStages } from "./seek-graph.js";
import { screenParams } from "./seek-edge-pass.js";
import { sourceComposite } from "./source-composite.js";
import { animatedDigit } from "./layer-vat.js";
const duration = 98 / 30 - 0.00001,
	span = 91 / 30;
function digitFov({ r }: { r: number }) {
	if (r < 9 / 19) return (82 * 9) / 19 / r;
	if (r < 9 / 16) return 82 + (2 * (r - 9 / 19)) / (9 / 16 - 9 / 19);
	if (r < 0.75) return 84 - (18 * (r - 9 / 16)) / (0.75 - 9 / 16);
	return 53 + 52 * Math.max(0, 1 - r);
}
export function glassPlan(
	session: Pick<
		LayerSession,
		"width" | "height" | "data" | "values" | "profile"
	>
) {
	const {
		width,
		height,
		values: [speed = 0.5, blur = 0.5, size = 0.375],
		data,
	} = session;
	const graph = layerGraph(session),
		stages = materialStages(session);
	if (
		stages.length !== 14 ||
		session.profile.clips?.length !== 1 ||
		session.profile.streams?.length !== 1
	)
		throw new Error("Incomplete countdown assets.");
	const [crop, x, y, layer, optics, aa, unmult, vat] = stages;
	const tracks = layerAnimation(data),
		outline = tracks({ name: "LumiLayer_63-trs#scale#vector" }),
		scale = tracks({ name: "LumiLayer_60-trs#scale#vector" }),
		zoom = tracks({ name: "LumiLayer_63-trs#p0_scale#vector" }),
		offset = tracks({ name: "LumiVATCountOne_58-effect0#camFOVOffset#number" }),
		fov = tracks({ name: "LumiOpticsCompensation_66-effect0#fov#number" });
	// The manager stretches once over the effect, with a minimum display interval of three seconds.
	const time = (f: FrameTime) =>
		duration *
		Math.min(
			1,
			(Math.round(f.seconds * 1e6) * (0.5 + speed)) /
				Math.max(3000000, Math.round(f.duration * 1e6))
		);
	const local = (f: FrameTime) => ({ ...f, time: time(f) });
	const lens = orbitLens(session),
		r = lens.aspect,
		s = 0.7 + size * 0.8,
		screen = screenParams(session);
	const footage = ({ seq }: { seq: number }) =>
		graph.stage({
			source: fragment({ bytes: crop }),
			inputs: { u_seqTexture: seq },
			uniforms: {
				u_yFlip: 1,
				u_convertAlpha: 0,
				u_ScreenParams: screen,
				u_scale: [s, s],
				u_rotation: 0,
				u_position: [0, 0],
				u_pivot: [0, 0],
				u_seqTexSize: [720, 1280],
				u_cropType: 1,
				u_edgeType: 3,
				u_opacity: 1,
			},
		});
	const project = ({
		input,
		base,
		mask,
		matte = false,
	}: {
		input: number;
		base?: number;
		mask?: number;
		matte?: boolean;
	}) =>
		graph.stage({
			source: orbitSource({ bytes: layer }),
			...orbitBindings({
				layer: input,
				base,
				mask,
				matteMode: 3,
				lens,
				alpha: 1,
			}),
			clock: (f) => {
				const t = local(f),
					k = ((matte ? outline(t) : scale(t)) * zoom(t)) / 10000;
				return [0, 0, k, 0, k * r, 0];
			},
		});
	const mask = project({ input: footage({ seq: -1 }), matte: true });
	const bottom = project({ input: 0 });
	const soft =
		blur <= 0.01 / 60
			? 0
			: graph.during({
					visible: (f) => time(f) < 3,
					render: () =>
						gaussianPass({
							graph,
							width,
							height,
							layer: 0,
							x,
							y,
							strength: 60 * blur,
							maximum: 60 * blur,
						}),
				});
	let base = project({ input: soft, base: bottom, mask });
	const atlases: ReturnType<typeof animatedDigit>["atlas"][] = [];
	const d = Math.max(r, 1) * s,
		angle = digitFov({ r });
	for (const [i, [w, h, frames]] of [
		[512, 128, 32],
		[512, 64, 32],
		[176, 31, 31],
	].entries()) {
		const { atlas, ...surface } = animatedDigit({
			mesh: stages[8 + i * 2],
			texture: stages[9 + i * 2],
			width: w,
			height: h,
			frames,
		});
		atlases.push(atlas);
		const digit = graph.during({
			visible: (f) => Math.floor(time(f)) === i,
			render: () => {
				const n = graph.stage({
					...surface,
					source: fragment({ bytes: vat }),
					inputs: { u_input: 0, positions: -2 - atlases.length },
					uniforms: {
						u_ScreenParams: screen,
						u_edgeType: 0,
						u_rotate: 0,
						u_offset: [0, 0],
						u_scale: [1, 1],
						u_padding: [0, 0],
					},
					clock: (f) => {
						const focal = d / Math.tan((angle * Math.PI) / 360);
						// The final digit moves along camera Z only when the size slider leaves its default.
						const depth =
							2.7 -
							(i === 2 ? (Math.sign(s - 1) * offset(local(f)) * s) / 1.5 : 0);
						return [
							focal / r,
							focal,
							-d * 1.0000019,
							-d,
							Math.min(29, (time(f) % 1) * 30),
							depth,
							depth * 1.000001907 - 0.002,
						];
					},
				});
				return n;
			},
		});
		base = project({ input: digit, base });
	}
	const lights = graph.during({
		visible: (f) => time(f) < span,
		render: () =>
			graph.stage({
				source: fragment({ bytes: unmult }),
				inputs: { u_inputTex: footage({ seq: -2 }) },
				uniforms: { u_unmult: 1 },
			}),
	});
	base = project({ input: lights, base });
	const lensLayer = graph.stage({
		source: fragment({
			bytes: optics,
			replace: { u_distortParam1: "qClock.x", u_distortParam2: "qClock.y" },
		}),
		inputs: { u_inputTexture: base },
		uniforms: {
			u_center: [0.5, 0.5],
			u_fovXScale: 1,
			u_fovYScale: 1 / r,
			u_inverseLensDistortion: 1,
			u_fillBorders: 0,
		},
		clock: (f) => {
			const t = fov(local(f)) / 180;
			return [14.77 * t ** 10 + 2.7 * t ** 3, 3.82 * t ** 2.54 + 0.529 * t];
		},
	});
	graph.stage({
		source: fragment({ bytes: aa }),
		inputs: { u_inputTexture: lensLayer },
		uniforms: { u_ScreenParams: screen },
	});
	// The movie header spans 3034 ms. Only the video decoder primes one frame behind the sequence.
	const indices = (f: FrameTime) => [
		imageIndex({ time: time(f), span, frames: 91, fps: 30 }),
	];
	return {
		graph,
		atlases,
		images: indices,
		video: (f: FrameTime) => [
			Math.max(
				0,
				imageIndex({ time: time(f), span, frames: 91, fps: 91000 / 3034 }) - 1
			),
		],
	};
}
export async function openGlassCountdown(session: LayerSession) {
	const active = await openLayerSession({ ...session, ...glassPlan(session) });
	return sourceComposite({ session: active, coverage: "premultiplied" });
}
