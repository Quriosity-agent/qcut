import type { FacePropSample } from "./face-prop-transform.js";
import type { ErasureOptions } from "./portrait-erasure.js";
import type { LayerGraph } from "./layer-composition.js";
import { layerAnimation } from "./layer-animation.js";
import { seekSeconds } from "./effect-clock.js";
import { portraitCutout } from "./portrait-cutout.js";
import { screenParams } from "./seek-edge-pass.js";
import { fragment } from "./seek-graph.js";
import { compositeLastLayer } from "./source-composite.js";

export function liftAnchor({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	let target = [0, 0];
	let anchor = [0, 0];
	let first = true;
	return ({ face }: { face: FacePropSample | null }) => {
		const p = face?.points[44],
			chin = face?.points[16];
		const found = p && chin && !face?.secondary;
		if (found) target = [p.x / width - 0.5, 0.5 - (2 * p.y - chin.y) / height];
		const distance =
			Math.abs(target[0] - anchor[0]) + Math.abs(target[1] - anchor[1]);
		if (first || distance > 0.2) anchor = found ? target : [0, 0];
		first = false;
		// Only positive offsets are damped. The opposite direction snaps on the same sample.
		anchor = target.map((point, i) =>
			point - anchor[i] < 0.001 ? point : (point + anchor[i]) * 0.5
		);
		return anchor;
	};
}

export function paperVisibility({
	readMask,
}: Pick<ErasureOptions, "readMask">) {
	let current = false,
		previous = false;
	return {
		// The controller reads the previous detection. The cutout pass sees this frame.
		foreground: () => {
			previous = current;
			current = readMask().bytes.some(Boolean);
			return current;
		},
		background: () => previous,
	};
}

export function paperLift({
	width,
	height,
	graph,
	shaders,
	script,
	values,
	readFace,
	readMask,
	background,
	profile,
}: ErasureOptions & { graph: LayerGraph; background: number }) {
	if (!readFace) throw new Error("Missing face tracker for paper lift.");
	const [
		speed = 0.33,
		size = 0.5,
		horizontal = 0.5,
		vertical = 0.5,
		intensity = 1,
	] = values;
	const pin = liftAnchor({ width, height });
	const channel = layerAnimation({
		animation: script,
		trackTable: "ae_attribute",
		subdivisions: 14,
		endpointsOnly: true,
	});
	const offsetX = channel({ name: "ADBE_Position_0_0" });
	const offsetY = channel({ name: "ADBE_Position_0_0", axis: 1 });
	const fade = channel({ name: "ADBE_IE_c87c1fe24f8b20e598ae0a3_0002_3_1" });
	const tick = ({ seconds }: { seconds: number }) =>
		seekSeconds({ seconds }) * (0.5 + 1.5 * speed) * 30;
	const visibility = paperVisibility({ readMask });
	const people = graph.during({
		visible: visibility.foreground,
		render: () =>
			portraitCutout({
				graph,
				width,
				height,
				bytes: shaders[13],
				maskAlpha: true,
			}),
	});
	graph.stage({
		source: fragment({
			bytes: Buffer.from(
				shaders[14].toString().replace(/\btexture\b/g, "qSampler")
			),
			replace: {
				movePos: "qClock.xy",
				movePosForHand: "qClock.zw",
				move2face: "qExtra.xy",
				alpha2bottom: "qExtra.z",
			},
		}),
		inputs: {
			inputTexture: 0,
			buttomTexture: background,
			mattingTexture: people,
			_MainTex: -2,
		},
		uniforms: {
			handScale: (0.6 + 0.8 * size) * Math.max(1, width / height),
			horValue: horizontal * 0.4 - 0.2,
			verValue: vertical * 0.6 - 0.3,
			intensity,
			u_ScreenParams: screenParams({ width, height }),
		},
		clock: (frame) => {
			const t = { time: tick(frame) };
			const x = offsetX(t) / 1080 - 0.5,
				y = offsetY(t) / 1920 - 0.5;
			const pos = pin({ face: readFace() });
			const active = visibility.background();
			return [
				active ? x : 0,
				active ? y : 0,
				x,
				y,
				...pos,
				active ? fade(t) : 0,
			];
		},
	});
	compositeLastLayer({ graph });
	const frames = profile.streams[0].strips[0].frames;
	function indices({ seconds }: { seconds: number }) {
		return {
			clips: [],
			streams: [Math.min(frames - 1, Math.floor(tick({ seconds })))],
		};
	}
	return { ...graph, indices };
}
