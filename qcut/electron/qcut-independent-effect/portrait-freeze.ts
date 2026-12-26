import { sampledAnimation } from "./animation-frames.js";
import { seekSeconds } from "./effect-clock.js";
import { layerGraph } from "./layer-composition.js";
import { fragment } from "./seek-graph.js";
import type { PORTRAIT_FREEZES } from "./portrait-freeze-presets.js";

export function freezeSchedule({ range }: { range: number }) {
	if (!Number.isFinite(range) || range < 0 || range > 1)
		throw new RangeError("Invalid capture interval.");
	const interval = Math.floor(1 + 19 * (0.3 + 0.7 * range));
	let frame = 0;
	let tick = 0;
	let grab = true;
	let capture = false;
	return ({ seconds, change }: { seconds: number; change: number }) => {
		// History repeats redraw against the same predecessor, even on a capture tick.
		if (change === 1) return { grab, capture };
		if (change === 0) frame = 0;
		// One scene update precedes the first decoded frame.
		grab = frame < 2 || seconds < 0.033;
		if (grab) tick = 0;
		capture = !grab && tick % interval === 0;
		if (!grab) tick++;
		frame++;
		return { grab, capture };
	};
}

function compositeSubject({ bytes }: { bytes: Buffer }) {
	const cutout = fragment({ bytes }).replace("void main ()", "void cutout()");
	// Only the grab clears the target. Transparent pixels keep earlier silhouettes.
	return (
		cutout +
		`
uniform sampler2D held;
void main(){
	vec4 previous = texture(held, vUv);
	if(qClock.x == 0.) { pixel = previous; return; }
	cutout();
	if(qClock.y == 0.) pixel += previous * (1. - pixel.a);
}`
	);
}

export function freezeGraph({
	width,
	height,
	values,
	profile,
	shaders,
	script,
}: {
	width: number;
	height: number;
	values: readonly (number | undefined)[];
	profile: (typeof PORTRAIT_FREEZES)[number];
	shaders: readonly Buffer[];
	script: Buffer;
}) {
	const graph = layerGraph({ width, height });
	const [
		intensity = profile.defaultValue,
		range = profile.secondaryDefault,
		speed = profile.extraControls[0].defaultValue,
		filter = profile.extraControls[1].defaultValue,
	] = values;
	const animate = sampledAnimation({
		text: script.toString("utf8"),
		name: "AE",
	});
	const position = animate({ key: "position", dimensions: 2 });
	const schedule = freezeSchedule({ range });
	const gain = (Math.min(width, height) * intensity) / 360;
	let grab = true;
	let capture = false;
	let offset = [0, 0];
	const subject = graph.stage({
		source: compositeSubject({ bytes: shaders[0] }),
		history: { held: { cache: 1, age: 1 } },
		clock: () => [Number(grab || capture), Number(grab)],
		width: 720,
		height: 1280,
		inputs: { u_base: 0, u_mask: -1 },
		uniforms: {},
	});
	const history = [
		{ source: 0, depth: 1, stride: 1, indexed: true },
		{ source: subject, depth: 1, stride: 1 },
	];
	graph.stage({
		source: fragment({ bytes: shaders[1] })
			.replace("#define v_uv1 vUv", "#define v_uv1 (vUv-qClock.xy)")
			.replace(
				"void main () {",
				"void main () { if (qClock.z>0.) { pixel=texture(u_base,vUv);return; }"
			),
		inputs: { u_src1: subject },
		history: { u_base: { cache: 0, age: 1 } },
		uniforms: { u_intensity2: filter },
		clock: () => [...offset, Number(grab), 1],
	});
	function historyTiming({
		seconds,
		duration,
		change,
	}: {
		seconds: number;
		duration: number;
		change: number;
	}) {
		const elapsed = seekSeconds({ seconds });
		({ grab, capture } = schedule({ seconds: elapsed, change }));
		const [x, y] = position({ seconds: (elapsed * (0.5 + speed * 1.5)) % 5 });
		offset = [((x - 540) * gain) / width, ((960 - y) * gain) / height];
		return graph.timing({ seconds, duration, time: elapsed });
	}
	return { ...graph, history, historyTiming };
}
