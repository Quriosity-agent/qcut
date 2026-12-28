import { PORTRAIT_SHAKE } from "./portrait-shake-presets.js";
import { readCurveSet } from "./animation-curves.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { pairedShaders } from "./layer-vertex.js";
import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { shakeSubject, type ShakePoint } from "./portrait-shake-subject.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

interface ShakeSettings {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	readFace?: () => FacePropSample | null;
	readPose?: () => BodyPose | null;
}

const center = { x: 0.5, y: 0.5 };
const expansion = [1.6, 1.8];

export function shakeAnchor({ locate }: { locate: () => ShakePoint }) {
	let previous = center;
	let target = center;
	let current = -1;
	let sampled = Number.POSITIVE_INFINITY;
	return ({ elapsed }: { elapsed: number }) => {
		const cycle = Math.floor(elapsed / 3);
		const frame = (elapsed % 3) * 30;
		const index = frame < 10 ? 0 : frame < 18 ? 1 : frame < 26 ? 2 : 3;
		const ordinal = cycle * 4 + index;
		const progress = (frame - [0, 10, 18, 26][index]) / 4;
		// The first detection of each push remains locked through the shake.
		if (ordinal !== current || progress < sampled) {
			if (ordinal !== current) {
				// Skipped beats inherit the last lock until the next loop resets it.
				const sameCycle = Math.floor(current / 4) === cycle;
				previous =
					ordinal > current &&
					(sameCycle || (index === 0 && ordinal === current + 1))
						? target
						: center;
			}
			target = index === 0 ? center : locate();
			current = ordinal;
			sampled = progress;
		}
		const t = Math.max(0, Math.min(1, progress));
		return {
			x: previous.x + (target.x - previous.x) * t,
			y: previous.y + (target.y - previous.y) * t,
		};
	};
}

function shakeTranslation({
	scale,
	anchor,
}: {
	scale: number;
	anchor: number;
}) {
	const shift = scale * (0.5 - anchor);
	const limit = Math.max(0, (scale - 1) / 2);
	return Math.max(-limit, Math.min(limit, shift));
}

export function shakeMotion({
	script,
	values,
	locate,
}: Pick<ShakeSettings, "script" | "values"> & { locate: () => ShakePoint }) {
	const [preset] = PORTRAIT_SHAKE;
	const [
		intensity = preset.defaultValue,
		speed = preset.secondaryDefault,
		size = preset.extraControls[0].defaultValue,
	] = values;
	const [push, shake, zoom, direction, steps, radial, extra] = readCurveSet({
		text: script.toString("utf8"),
		name: "AE",
		tracks: [
			"Position_0",
			"Position_1",
			"Scale",
			"Blur1_intensity",
			"Blur1_steps",
			"BlurR_intensity",
			"Blur2_intensity",
		],
	});
	const anchor = shakeAnchor({ locate });
	return ({ seconds, aspect }: { seconds: number; aspect: number }) => {
		const elapsed = seekSeconds({ seconds }) * (0.5 + 1.5 * speed);
		const local = { seconds: elapsed % 3 };
		const point = anchor({ elapsed });
		const progress = Math.max(0, Math.min(1, (push(local)[1] - 960) / 290));
		const scale = 1 + (zoom(local)[0] / 100 - 1) * size * 2;
		const dx = shakeTranslation({
			scale,
			anchor: 0.5 + (point.x - 0.5) * progress,
		});
		const dy = shakeTranslation({
			scale,
			anchor: 0.5 + (point.y - 0.5) * progress,
		});
		const jitter = ((960 - shake(local)[1]) * intensity * 2) / (1080 * aspect);
		const sx = expansion[0] / scale;
		const sy = expansion[1] / scale;
		return {
			transform: [
				sx,
				sy,
				(1 - sx) / 2 - dx / scale,
				(1 - sy) / 2 - (dy + jitter) / scale,
			],
			direction: [
				steps(local)[0],
				Math.floor(
					((direction(local)[0] + extra(local)[0]) * intensity * 2) /
						expansion[1]
				),
			],
			radial: [radial(local)[0] * size * 2],
		};
	};
}

export function portraitShakeGraph({
	width,
	height,
	shaders,
	script,
	values,
	readFace,
	readPose,
}: ShakeSettings) {
	if (!readFace || !readPose) throw new Error("Missing shake camera trackers.");
	if (
		![width, height].every((v) => Number.isSafeInteger(v) && v > 0) ||
		values.some((v) => v !== undefined && !(v >= 0 && v <= 1))
	)
		throw new RangeError("Invalid shake camera inputs.");
	if (shaders.length !== 6)
		throw new Error("Incomplete shake camera material.");
	const [frame, vertex, blur, radial, crop, cropVertex] = shaders;
	const size = {
		width: Math.max(1, Math.trunc(width * expansion[0])),
		height: Math.max(1, Math.trunc(height * expansion[1])),
	};
	const at = shakeMotion({
		script,
		values,
		locate: () =>
			shakeSubject({ width, height, face: readFace(), body: readPose() }),
	});
	const aspect = height / Math.min(width, height);
	let motion = at({ seconds: 0, aspect });
	const graph = layerGraph({ width, height });
	const u_ScreenParams = screenParams(size);
	const moved = graph.stage({
		...size,
		...pairedShaders({
			fragment: frame,
			vertex,
			replace: {
				u_mat:
					"mat4(qClock.x,0.,0.,0.,0.,qClock.y,0.,0.,0.,0.,1.,0.,qClock.zw,0.,1.)",
			},
		}),
		inputs: { u_inputTex: 0 },
		uniforms: {},
		clock: () => motion.transform,
	});
	const stretched = graph.stage({
		...size,
		source: fragment({
			bytes: blur,
			replace: { u_Steps: "qClock.x", u_Sample: "qClock.y" },
		}),
		inputs: { u_InputTexture: moved },
		uniforms: { u_ScreenParams, u_Angle: 90, u_ExpandFlag: 0, u_mirrorEdge: 0 },
		clock: () => motion.direction,
	});
	const streak = graph.stage({
		...size,
		source: fragment({ bytes: radial, replace: { u_Amount: "qClock.x" } }),
		inputs: { u_InputTex: stretched },
		uniforms: { u_ScreenParams, u_Quality: 10, u_Center: [0.5, 0.5] },
		clock: () => motion.radial,
	});
	graph.stage({
		...pairedShaders({ fragment: crop, vertex: cropVertex }),
		inputs: { u_inputTex: streak },
		uniforms: { u_expand: expansion },
	});
	compositeLastLayer({ graph });
	return {
		...graph,
		update: ({ seconds }: { seconds: number }) => {
			motion = at({ seconds, aspect });
		},
		indices: () => [],
	};
}
