import { copyNeon as copyWithSourceAlpha } from "./signal-shaders.js";
import { compositeLastLayer } from "./source-composite.js";
import { withFeedback } from "./portrait-feedback.js";
import { doorLight, doorSurface } from "./portrait-door-light.js";
import type { FacePropSample } from "./face-prop-transform.js";
import { layerGraph, type FrameTime } from "./layer-composition.js";
import { orbitBindings, orbitLens, orbitSource } from "./layer-orbit.js";
import { doorControls, doorMotion } from "./portrait-door-motion.js";
import { doorStream, doorVertex } from "./portrait-door-mesh.js";
import { eraseForeground, eraserResolution } from "./portrait-eraser.js";
import { fragment } from "./seek-graph.js";

export function doorGraph({
	width,
	height,
	maskWidth,
	maskHeight,
	mask,
	shaders,
	script,
	values,
	readFace,
}: {
	width: number;
	height: number;
	maskWidth: number;
	maskHeight: number;
	mask: Uint8Array;
	shaders: readonly Buffer[];
	script: Buffer;
	values: readonly (number | undefined)[];
	readFace?: () => FacePropSample | null;
}) {
	if (shaders.length !== 16)
		throw new Error("Incomplete revolving door material.");
	const graph = layerGraph({ width, height });
	const controls = doorControls({ values });
	const animate = doorMotion({ script, speed: controls.speed });
	const { data, geometry, left, right, update } = doorStream({
		maskWidth,
		maskHeight,
		mask,
	});
	const [masking, composite] = shaders.slice(13);
	const stretch = 0.95;
	const downsampled = eraserResolution({ width, height, ratio: stretch });
	const erased = eraseForeground({
		graph,
		width,
		height,
		shaders,
		quality: 0.42,
		stretch,
		singleFill: true,
	});
	// The eraser leaves coverage in alpha until the full-size background pass.
	const fill = graph.stage({
		source: copyWithSourceAlpha,
		inputs: { source: 0, outsideImageTexture: erased },
		uniforms: {},
	});
	const lens = orbitLens({ width, height });
	const layerSource = orbitSource({
		bytes: composite,
		animateOpacity: true,
	}).replace(/uniform\s+float\s+u_doorop\s*;/, "\n#define u_doorop qClock.x\n");
	const surfaceSource = doorSurface({ bytes: shaders[15] });
	const history: {
		source: number;
		depth: number;
		stride: number;
		indexed: boolean;
	}[] = [];
	function capture({ source }: { source: number }) {
		const cache = history.length;
		history.push({ source, depth: 1, stride: 1, indexed: true });
		return { cache, age: 1 };
	}
	let reset = true;
	const maskSource = fragment({ bytes: masking });
	// The interior cut-out and its backdrop freeze together while the distant layer stays live.
	function snapshot({ rightSide }: { rightSide: boolean }) {
		const until = rightSide ? 0.766667 : 0.08;
		return (frame: FrameTime) => [
			0,
			0,
			Number(reset || animate(frame).time < until),
			1,
		];
	}
	const background = graph.stage({
		source: maskSource,
		inputs: { u_inputTexture2: 0 },
		history: { u_inputTexture: capture({ source: fill }) },
		clock: snapshot({ rightSide: true }),
		uniforms: { u_op: 1.2 },
	});
	function panel({
		panel,
		rightSide,
	}: {
		panel: typeof left;
		rightSide: boolean;
	}) {
		const surface = {
			geometry,
			vertex: doorVertex,
			depthClear: "transparent-replace" as const,
			uniforms: { aspect: lens.aspect, thickness: controls.thickness },
		};
		const clock = snapshot({ rightSide });
		const photo = graph.stage({
			source: maskSource,
			inputs: { u_inputTexture2: 0 },
			history: { u_inputTexture: capture({ source: 0 }) },
			uniforms: { u_op: 1.2 },
			clock,
		});
		const door = graph.stage({
			...surface,
			source: surfaceSource,
			uniforms: {
				...surface.uniforms,
				...doorLight({ width, height, right: rightSide }),
			},
			inputs: { surface: -2, photo, u_inputTexture: controls.wood },
			clock: (frame) =>
				panel.clock({
					angle: rightSide ? animate(frame).right : animate(frame).left,
				}),
		});
		const opening = graph.stage({
			source: maskSource,
			history: { u_inputTexture: capture({ source: door }) },
			clock,
			inputs: { u_inputTexture2: photo },
			uniforms: { u_op: 0 },
		});
		return { door, opening };
	}
	const inner = panel({ panel: right, rightSide: true });
	const outer = panel({ panel: left, rightSide: false });
	type Motion = ReturnType<typeof animate>;
	function layer({
		source,
		base,
		scale,
		alpha,
		mirror = false,
		merge = true,
		margin = controls.margin,
		edge = 0,
		bg = 0,
		open = false,
		reduced = false,
	}: {
		source: number;
		base: number;
		scale?: keyof Pick<Motion, "background" | "interior" | "exterior">;
		alpha?: keyof Pick<Motion, "inside" | "outside">;
		mirror?: boolean;
		merge?: boolean;
		margin?: number;
		edge?: number;
		bg?: number;
		open?: boolean;
		reduced?: boolean;
	}) {
		const bindings = orbitBindings({
			lens,
			layer: source,
			base: merge ? base : undefined,
			mirror,
		});
		return graph.stage({
			source: layerSource,
			...(reduced ? downsampled : {}),
			inputs: { ...bindings.inputs, u_baseTexure: base },
			uniforms: {
				...bindings.uniforms,
				u_texop: edge,
				u_bgtexop: bg,
				u_mirroop: margin,
			},
			clock: (stamp: FrameTime) => {
				const state = animate(stamp);
				const size = scale ? state[scale] : 1;
				return [
					open ? state.open : 1,
					0,
					size,
					0,
					size * lens.aspect,
					0,
					alpha ? state[alpha] : 1,
				];
			},
		});
	}
	const room = layer({
		reduced: true,
		source: background,
		base: inner.opening,
		scale: "interior",
		mirror: true,
		merge: false,
		bg: 5.8,
	});
	const far = layer({
		source: fill,
		base: 0,
		scale: "background",
		mirror: true,
		merge: false,
		bg: 0.6,
	});
	const back = layer({
		reduced: true,
		source: room,
		base: far,
		mirror: true,
		alpha: "inside",
		edge: -0.6,
	});
	const middle = layer({
		reduced: true,
		source: inner.door,
		base: back,
		scale: "interior",
		alpha: "inside",
	});
	const front = layer({
		source: outer.opening,
		base: middle,
		scale: "exterior",
		alpha: "outside",
		margin: 2,
	});
	layer({
		source: outer.door,
		base: front,
		scale: "exterior",
		alpha: "outside",
		margin: 2,
		open: true,
	});
	compositeLastLayer({ graph });
	const feedback = withFeedback({ graph, history });
	return {
		...feedback,
		historyTiming: (stamp: Parameters<typeof feedback.historyTiming>[0]) => {
			reset = stamp.change === 0;
			return feedback.historyTiming(stamp);
		},
		data,
		update: ({ bytes, seconds }: { bytes: Uint8Array; seconds: number }) => {
			const state = animate({ seconds });
			update({
				matte: bytes,
				time: state.time,
				seconds,
				multiple: Boolean(readFace?.()?.secondary),
			});
		},
	};
}
