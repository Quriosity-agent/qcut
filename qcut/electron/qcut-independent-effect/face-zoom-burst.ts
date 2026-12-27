import { cameraTracks, type FlashControls } from "./camera-flash-motion.js";
import { seekSeconds } from "./effect-clock.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph } from "./layer-composition.js";
import { beamRays } from "./portrait-beam.js";
import { fragment } from "./seek-graph.js";

const expansion = 1.6;

// With an even canvas and an integral 8:5 expansion the resting crop lands on
// the original grid. Off-grid, the tracked anchor still affects mirror-edge rounding.
export function alignedBurstCanvas({
	width,
	height,
}: Pick<FlashControls, "width" | "height">) {
	return [width, height].every(
		(side) => side % 2 === 0 && Number.isInteger(side * expansion)
	);
}

export function burstElapsed({
	values,
	seconds,
}: Pick<FlashControls, "values"> & { seconds: number }) {
	return seekSeconds({ seconds }) * (0.5 + 1.5 * (values[2] ?? 0.333333333));
}

export function burstMotion(options: FlashControls) {
	const { curves, vw, vh } = cameraTracks(options);
	const [scale, radial] = curves({
		name: "AE",
		tracks: ["ADBE Scale", "ADBE Radial Blur-0001"],
	});
	const [, , , range = 0.5, intensity = 0.285] = options.values;
	const size = [vw * expansion, vh * expansion];
	function frame({
		seconds,
		sample,
	}: {
		seconds: number;
		sample: FacePropSample | null;
	}) {
		const point = sample?.points[46];
		const x = point ? point.x / options.width : 0.5;
		const y = point ? 1 - point.y / options.height : 0.5;
		const cx = (0.3 + x) / expansion;
		const cy = (0.3 + y) / expansion;
		const t = { seconds: burstElapsed({ values: options.values, seconds }) };
		const zoom = 1 + (scale(t)[0] * 0.01 - 1) * (0.24 + 0.76 * range);
		const amount = radial(t)[0] * 0.01;
		const now = t.seconds < 18 / 25 ? amount : 0;
		return {
			active: t.seconds < 1,
			transform: [cx, cy, expansion / zoom, x, y],
			light: [now, now * 3, cx, cy, 25 + 50 * now],
			blur: [
				size[0] * cx,
				size[1] * cy,
				1 + amount * 0.2 * (0.5 + 3.5 * intensity),
			],
		};
	}
	return { size, frame };
}

export function zoomBurstGraph({
	width,
	height,
	values,
	script,
	shaders,
	readFace,
}: Omit<FlashControls, "animation"> & {
	script: Buffer;
	shaders: readonly Buffer[];
	readFace?: () => FacePropSample | null;
}) {
	const graph = layerGraph({ width, height });
	const motion = burstMotion({ width, height, values, animation: script });
	let state = motion.frame({ seconds: 0, sample: null });
	const [light = 1] = values;
	const size = {
		width: Math.floor(width * expansion),
		height: Math.floor(height * expansion),
	};
	function move({ bytes, source }: { bytes: Buffer; source: number }) {
		// The matte arrives in top-left image coordinates. Reflect its lookup after the camera transform.
		const uv = "((vUv-qClock.xy)*qClock.z+vec2(qClock.w,qExtra.x))";
		const textureUv =
			source === 0 ? uv : "(vec2(0.,1.)+vec2(1.,-1.)*" + uv + ")";
		return graph.stage({
			...size,
			source: fragment({ bytes }).replace(
				"#define v_uv vUv",
				"#define v_uv " + textureUv
			),
			inputs: { u_base: source },
			uniforms: {},
			clock: () => state.transform,
		});
	}
	const base = move({ bytes: shaders[0], source: 0 });
	const output = graph.during({
		visible: () => state.active,
		render: () => {
			const matte = move({ bytes: shaders[1], source: -1 });
			const rays = beamRays({
				graph,
				...size,
				base,
				matte,
				range: 1,
				highlight: shaders[2],
				ray: shaders[3],
				blur: shaders[4],
				clock: () => state.light,
			});
			const glow = graph.stage({
				...size,
				source: fragment({ bytes: shaders[5] }),
				inputs: { u_base: base, u_src1: rays },
				uniforms: { u_opacity1: light },
			});
			return graph.stage({
				...size,
				source: fragment({
					bytes: shaders[6],
					replace: { u_center: "qClock.xy", u_amount: "qClock.z" },
				}),
				inputs: { u_tex: glow },
				uniforms: { u_size: motion.size },
				clock: () => state.blur,
			});
		},
	});
	// The expanded plane still resolves at rest, including fractional canvas sizes.
	const crop = fragment({ bytes: shaders[7] })
		.replace("#define v_uv vUv", "#define v_uv ((vUv-.5)/1.6+.5)")
		.replace("void main", "uniform sampler2D qRest;\nvoid main")
		.replace(
			"texture2D(u_base, v_uv)",
			"(qClock.x>0.?texture(u_base,v_uv):texture(qRest,v_uv))"
		);
	if (!crop.includes("texture(qRest"))
		throw new Error("Missing zoom crop sampler.");
	graph.stage({
		source: crop,
		inputs: { u_base: output, qRest: base },
		uniforms: {},
		clock: () => [Number(state.active)],
	});
	return {
		...graph,
		indices: () => [],
		update: ({ seconds }: { seconds: number }) => {
			state = motion.frame({ seconds, sample: readFace?.() ?? null });
		},
	};
}
