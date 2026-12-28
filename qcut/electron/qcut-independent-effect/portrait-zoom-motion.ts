import { skeletonHead } from "./portrait-subject.js";
import { seekSeconds } from "./effect-clock.js";
import { layerAnimation } from "./layer-animation.js";
import { landmarkRectangle } from "./face-rectangle.js";
import type { BodyPose } from "./effect-pose.js";
import type { FacePropSample } from "./face-prop-transform.js";

interface Canvas {
	width: number;
	height: number;
}
export interface ZoomInputs extends Canvas {
	values: readonly (number | undefined)[];
	script: Buffer;
	readFace?: () => FacePropSample | null;
	readPose?: () => BodyPose | null;
}
interface Anchor {
	x: number;
	y: number;
}

export function zoomAnchor({
	width,
	height,
	readFace,
	readPose,
}: Pick<ZoomInputs, "width" | "height" | "readFace" | "readPose">) {
	const sample = readFace?.();
	if (sample?.points.length) {
		const rect = landmarkRectangle({
			sample,
			width,
			height,
			compact: true,
			multiFace: false,
		});
		return { x: rect.x + rect.width * 0.5, y: rect.y + rect.height * 0.5 };
	}
	return skeletonHead({ body: readPose?.() }) ?? { x: 0.5, y: 0.75 };
}

const lockFrame = 43;
const pushEndFrame = 48;

export function portraitZoomClock({
	seconds,
	values,
}: Pick<ZoomInputs, "values"> & { seconds: number }) {
	const speed = values[1] ?? 0.333333333;
	const rate = 0.5 + speed * 1.5;
	const time = Math.max(0, Math.min(60, seekSeconds({ seconds }) * rate * 30));
	return { time, tracking: time < lockFrame };
}

export const zoomExpansion = 1.4;
function project({
	base,
	extent,
	scale,
	anchor,
	weight,
}: {
	base: number;
	extent: number;
	scale: number;
	anchor: number;
	weight: number;
}) {
	const half = extent * 0.5;
	const center = Math.fround(half * zoomExpansion);
	const target = Math.fround(center - (anchor - 0.5) * extent * scale);
	const original = center + base;
	const offset = original + weight * (target - original);
	const limit = half * (scale - 1);
	return Math.min(center + limit, Math.max(center - limit, offset));
}

export function zoomMotion(options: ZoomInputs) {
	const { width, height, script, values } = options;
	const [intensity = 0.8] = values;
	const relative = intensity / 0.7;
	const factor = 1080 / Math.min(width, height);
	const w = width * factor,
		h = height * factor;
	const screen = [w * zoomExpansion, h * zoomExpansion];
	const radius = Math.hypot(w, h) * 0.5;
	const read = layerAnimation({ animation: script, trackTable: "AE" });
	const light = read({ name: "light" });
	const position = ({ name }: { name: string }) => [
		read({ name }),
		read({ name, axis: 1 }),
	];
	const [dx, dy] = position({ name: "position0" });
	function branch({ foreground }: { foreground: boolean }) {
		const suffix = foreground ? "1" : "0";
		const letter = foreground ? "b" : "a";
		const [x, y] = position({ name: "position1" + letter });
		const scale = read({ name: "scale1" + letter });
		const fov = read({ name: "fov" + suffix }),
			bulge = read({ name: "bulge" + suffix });
		const gaussian = read({ name: "gsBlur" + suffix }),
			radial = read({ name: "rBlur" + suffix });
		return ({ time, anchor }: { time: number; anchor: Anchor }) => {
			const frame = { time },
				movement = { time: Math.min(time, pushEndFrame) };
			const weight = Math.min(
				1,
				Math.max(0, (time - lockFrame) / (pushEndFrame - lockFrame))
			);
			const s = scale(frame) / 100;
			const px = project({
				base: dx(movement) + x(movement) - 806,
				extent: w,
				scale: s,
				anchor: anchor.x,
				weight,
			});
			const py = project({
				base: 1394 - dy(movement) - y(movement),
				extent: h,
				scale: s,
				anchor: anchor.y,
				weight,
			});
			return {
				transform: [px, py, s],
				lens: [
					0.3 * Math.tan((-fov(frame) * relative * 0.425 * Math.PI) / 180),
				],
				height: [bulge(frame) * 0.015 * relative],
				blur: [Math.floor(Math.max(0, gaussian(frame)))],
				radial: [radial(frame), px / screen[0], py / screen[1]],
			};
		};
	}
	const a = branch({ foreground: false }),
		b = branch({ foreground: true });
	let anchor: Anchor | undefined;
	const frame = ({ seconds }: { seconds: number }) => {
		const { time, tracking } = portraitZoomClock({ seconds, values });
		// Lock before the five-frame push so tracking cannot move a held zoom.
		if (!anchor || tracking) anchor = zoomAnchor(options);
		const params = { time, anchor };
		return { layers: [a(params), b(params)], light: [light({ time }) * 0.01] };
	};
	return { screen, sprite: [w, h], radius, frame };
}
