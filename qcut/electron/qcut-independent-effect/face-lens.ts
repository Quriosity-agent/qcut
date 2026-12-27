import { spinCamera } from "./face-spin.js";
import type { FollowFace } from "./follow-crop.js";
import { leakCamera } from "./face-leak.js";
import { chromaticCamera } from "./face-chromatic.js";
import { stretchCamera } from "./face-stretch.js";
import { zoomBurstGraph } from "./face-zoom-burst.js";
import { featureGraph } from "./face-features.js";
import { ease } from "./camera-path.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { FacePropSample } from "./face-prop-transform.js";
import type { FACE_LENSES } from "./face-lens-presets.js";

export interface FaceLensOptions {
	profile: (typeof FACE_LENSES)[number];
	width: number;
	height: number;
	frameRate: number;
	values: readonly (number | undefined)[];
	shaders: readonly Buffer[];
	script: Buffer;
	controller?: Buffer;
	readFace?: () => FacePropSample | null;
	readFocus?: () => FollowFace | undefined;
}

export function headLensFrame({
	sample,
	width,
	height,
	seconds,
	speed,
	range,
}: Pick<FaceLensOptions, "width" | "height"> & {
	sample: FacePropSample | null;
	seconds: number;
	speed: number;
	range: number;
}) {
	if (!sample) return [0, 0, 0, 0];
	const { points, yaw = 0 } = sample;
	const mid = points[44];
	const side = points[yaw < 0 ? 52 : 61];
	// Strong yaw extrapolates past the temple. Clamping here shifts the mask on profiles.
	const t = 2 * Math.abs(yaw);
	const x = (mid.x + (side.x - mid.x) * t) / width;
	const y = 1 - (mid.y + (side.y - mid.y) * t) / height;
	const diameter = ((2 + 2 * range) * (points[16].y - points[43].y)) / height;
	const phase = ease({
		keys: [0.04, 0.83, 0, 0.91],
		iterations: 13,
		t: 0.6 * seekSeconds({ seconds }),
	});
	return [x, y, diameter, phase * (0.45 + 1.55 * speed)];
}

export function faceLensGraph({
	profile,
	width,
	height,
	values,
	shaders,
	script,
	controller,
	readFace,
	readFocus,
}: FaceLensOptions) {
	if (profile.layout === "spin")
		return spinCamera({
			width,
			height,
			values,
			shaders,
			script,
			controller,
			readFace,
		});
	if (profile.layout === "leak")
		return leakCamera({
			width,
			height,
			values,
			profile,
			script,
			shaders,
			readFocus,
		});
	if (profile.layout === "chromatic")
		return chromaticCamera({
			width,
			height,
			values,
			script,
			shaders,
			readFace,
		});
	if (profile.layout === "stretch")
		return stretchCamera({ width, height, values, script, shaders, readFace });
	if (profile.layout === "quick-zoom")
		return zoomBurstGraph({ width, height, values, shaders, script, readFace });
	if (profile.layout === "features")
		return featureGraph({ width, height, shaders, readFace });
	const speed = values[0] ?? profile.defaultValue;
	const range = values[1] ?? profile.secondaryDefault;
	const intensity = values[2] ?? profile.extraControls[0].defaultValue;
	const graph = layerGraph({ width, height });
	let frame = [0, 0, 0, 0];
	const clock = () => frame;
	// Metal folds both reversed clamps to one. Only the visibility gate uses the eased time.
	const replace = { pos: "qClock.xy", timek: "1.0" };
	const mask = graph.stage({
		source: fragment({
			bytes: shaders[0],
			replace: {
				...replace,
				diameter: "qClock.z",
				timek: "(qClock.w<0.02 ? 0.0 : 1.0)",
			},
		}).replace(/uniform\s+int\s+flag\s*;/, "const int flag=1;"),
		inputs: {},
		uniforms: { ratio: width / height, edgeR: 1.26 },
		clock,
	});
	graph.stage({
		source: fragment({ bytes: shaders[1], replace }),
		inputs: { inputImageTexture: mask, originInput: 0 },
		uniforms: { intensity },
		clock,
	});
	return {
		...graph,
		indices: () => [],
		update({ seconds }: { seconds: number }) {
			frame = headLensFrame({
				sample: readFace?.() ?? null,
				width,
				height,
				seconds,
				speed,
				range,
			});
		},
	};
}
