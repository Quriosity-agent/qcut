import type { LayerSession } from "./layer-session.js";
import { pairedShaders } from "./layer-vertex.js";
import { fragment, materialStages, openGraphSession } from "./seek-graph.js";
import { SEEK_SEGMENTS_PRESETS } from "./seek-segments-presets.js";
import { sourceOverStage } from "./source-composite.js";

export type SegmentKind = (typeof SEEK_SEGMENTS_PRESETS)[number]["kind"];

export function isSegment(kind: string): kind is SegmentKind {
	return SEEK_SEGMENTS_PRESETS.some((preset) => preset.kind === kind);
}

export function focusTiming({ rate }: { rate?: number }) {
	const streamSpeed = rate === undefined ? 1 : 0.5 + 1.5 * Math.fround(rate);
	return {
		streamSpeed,
		clock: ({ seconds }: { seconds: number }) => [
			(Math.round(seconds * 1e6) / 1e6) * streamSpeed,
		],
	};
}

function openFocus({ ...session }: LayerSession) {
	const {
		width,
		height,
		values: [rate, blur = 0.25],
	} = session;
	const [kernel, zoom, blend, kernelVertex, zoomVertex] =
		materialStages(session);
	const replace = { timer: "qClock.x" };
	const axis = pairedShaders({
		fragment: kernel,
		vertex: kernelVertex,
		replace,
	});
	const scale = Math.min(width, height) / 720;
	const blurSize = 4 * blur;
	return openGraphSession({
		...session,
		...focusTiming({ rate }),
		passes: [
			{
				...axis,
				inputs: { inputImageTexture: 0 },
				uniforms: { blurSize, texelWidthOffset: scale / width },
			},
			{
				...axis,
				inputs: { inputImageTexture: 1 },
				uniforms: { blurSize, texelHeightOffset: scale / height },
			},
			{
				...pairedShaders({ fragment: zoom, vertex: zoomVertex, replace }),
				inputs: { inputImageTexture: 2 },
				uniforms: {},
			},
			{
				source: fragment({ bytes: blend }),
				inputs: { inputImageTexture: 3, _MainTex: -1 },
				uniforms: {
					baseTexWidth: Math.trunc(width / scale),
					baseTexHeight: Math.trunc(height / scale),
					fullBlendTexSize: [500, 889],
					blendMode: 19,
					alphaFactor: 1,
				},
				sourceAlpha: true,
			},
			sourceOverStage({ layer: 4 }),
		],
	});
}

function impactUpdate({
	seconds,
	frameRate,
}: {
	seconds: number;
	frameRate: number;
}) {
	// The engine computes delta from two independently quantized timestamps.
	const stamp = Math.round(seconds * 1e6) / 1e6;
	const previous = Math.max(
		0,
		Math.round((seconds - 1 / frameRate) * 1e6) / 1e6
	);
	const delta = stamp - previous;
	return { elapsed: stamp + delta - 0.7, delta };
}

export function impactIndex({
	seconds,
	frameRate,
}: {
	seconds: number;
	frameRate: number;
}) {
	if (
		!(
			Number.isFinite(seconds) &&
			seconds >= 0 &&
			Number.isFinite(frameRate) &&
			frameRate > 0 &&
			frameRate <= 240
		)
	)
		throw new RangeError("Invalid impact animation timestamp.");
	const { elapsed, delta } = impactUpdate({ seconds, frameRate });
	if (elapsed < 0 || elapsed >= 18 / 16) return -1;
	// An unchanged seek position lets the sprite advance by delta. Only an exact tie
	// at the visibility boundary starts such a run, which must survive random seeks.
	let target = elapsed;
	for (let back = 1; target > 0 && back <= seconds * frameRate + 1; back++) {
		const prior = impactUpdate({
			seconds: seconds - back / frameRate,
			frameRate,
		});
		if (prior.elapsed < 0 || prior.elapsed + prior.delta !== target) break;
		target = prior.elapsed;
	}
	const local = target === 0 ? elapsed + delta : elapsed;
	return Math.min(17, Math.floor(local * 16 + 1e-6));
}

function openImpact({ ...session }: LayerSession) {
	const {
		width,
		height,
		values: [hue = 1],
		frameRate,
	} = session;
	const [sprite, overlay] = materialStages(session);
	const frame = ({ seconds }: { seconds: number }) =>
		impactIndex({ seconds, frameRate });
	const source = fragment({ bytes: sprite });
	return openGraphSession({
		...session,
		indices: (stamp) => [Math.max(0, frame(stamp))],
		clock: (stamp) => [Number(frame(stamp) >= 0)],
		passes: [
			{
				source:
					source.replace("void main", "void drawImpact") +
					`
void main() {
 if (qClock.x == 0.) pixel = vec4(0.);
 else drawImpact();
}`,
				inputs: { _MainTex: -1 },
				uniforms: {
					u_ScreenParams: [width, height, 1 / width, 1 / height],
					fullBlendTexSize: [720, 1280],
					alphaFactor: 1,
					_h: hue,
					mattingValue: 1,
				},
			},
			{
				source: fragment({ bytes: overlay }),
				inputs: { mainTexture: 0, inputTex: 1 },
				uniforms: {},
			},
			sourceOverStage({ layer: 2 }),
		],
	});
}

export function openSegment({
	kind,
	...session
}: LayerSession & { kind: SegmentKind }) {
	switch (kind) {
		case "iris-focus":
			return openFocus(session);
		case "impact-burst":
			return openImpact(session);
	}
}
