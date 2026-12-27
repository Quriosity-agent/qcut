import type { IndependentEffectFrameRequest } from "../jianying-effect/jianying-effect-contract.js";
import type { EffectSession } from "./session.js";
import type { independentEffectProfile } from "./profiles.js";

export function retainedHistoryFrames({
	profile,
}: {
	profile: ReturnType<typeof independentEffectProfile>;
}) {
	if (profile.family === "face-prop" || profile.family === "portrait-effect")
		return 1;
	if (profile.family === "temporal") {
		switch (profile.kind) {
			case "echo-ii":
				return 5;
			case "stall":
				return 2;
			default:
				return 1;
		}
	}
	return profile.family === "seek" &&
		(profile.kind === "swing-retime" ||
			profile.kind === "live-intro" ||
			profile.kind === "vhs-memory" ||
			profile.kind === "snapshot-stack" ||
			profile.kind === "glitch-hold" ||
			profile.kind === "color-grain" ||
			profile.kind === "negative-trail" ||
			profile.kind === "dv-fields" ||
			profile.kind === "dcr-camcorder" ||
			profile.kind === "focus-dv" ||
			profile.kind === "spectrum-phantom" ||
			profile.kind === "analog-shutdown" ||
			profile.kind === "light-flow" ||
			profile.kind === "rewind-grab" ||
			profile.kind === "burst-contact" ||
			profile.kind === "glitter-stars" ||
			profile.kind === "vertigo-trail" ||
			profile.kind === "rainbow-trail")
		? 1
		: 0;
}

export function validateSequence({
	request,
}: {
	request: IndependentEffectFrameRequest;
}) {
	const { sequenceId, still, effects, width, height } = request;
	if (still !== undefined && typeof still !== "boolean")
		throw new Error("Invalid independent still flag.");
	if (
		still &&
		(sequenceId !== undefined ||
			effects.length !== 1 ||
			width * height > 256 ** 2 ||
			effects[0].frame > 120)
	)
		throw new Error("Invalid independent cover.");
	if (sequenceId === undefined) return;
	if (typeof sequenceId !== "string" || !/^[\w-]{1,96}$/.test(sequenceId))
		throw new Error("Invalid independent frame sequence.");
	let previous = -1;
	for (const { layerIndex } of effects) {
		if (
			layerIndex === undefined ||
			!Number.isSafeInteger(layerIndex) ||
			layerIndex <= previous
		)
			throw new Error("Invalid independent layer order.");
		previous = layerIndex;
	}
}

export function recentHistoryFrame() {
	let last: { key: string; input: Buffer; output: Uint8Array } | undefined;
	return {
		find({ key, input }: { key: string; input: Uint8Array }) {
			if (last?.key === key && last.input.equals(input))
				return new Uint8Array(last.output);
		},
		store({
			key,
			input,
			output,
		}: {
			key: string;
			input: Uint8Array;
			output: Uint8Array;
		}) {
			last = { key, input: Buffer.from(input), output: new Uint8Array(output) };
		},
		clear() {
			last = undefined;
		},
	};
}

interface HistoryLayer {
	key: string;
	history: number;
	frame: number;
}
export function requireContinuity({
	layers,
	retained,
	nextFrames,
}: {
	layers: readonly HistoryLayer[];
	retained: ReadonlySet<string>;
	nextFrames: ReadonlyMap<string, number>;
}) {
	let missing = 0;
	for (const { key, history, frame } of layers) {
		if (!history) continue;
		if (!retained.has(key))
			throw new Error(
				"Too many simultaneous history effects for this frame size."
			);
		if (frame !== nextFrames.get(key)) missing = Math.max(missing, frame);
	}
	// Electron preserves the message across IPC, but drops custom exception fields.
	if (missing > 0) throw new Error("QCUT_EFFECT_REPLAY_REQUIRED_" + missing);
}

export async function renderCover({
	session,
	request,
	history,
	signal,
}: {
	session: EffectSession;
	request: IndependentEffectFrameRequest;
	history: number;
	signal: AbortSignal;
}) {
	const { frame, durationSeconds: duration, spectrum } = request.effects[0];
	const draw = ({ index }: { index: number }) => {
		signal.throwIfAborted();
		return session.draw({
			input: request.rgba,
			...(spectrum ? { spectrum } : {}),
			seconds: index / request.frameRate,
			duration,
		});
	};
	if (!history) return draw({ index: frame });
	// A cover has a static source. Its short history never replaces the timeline session.
	return Array.from({ length: frame + 1 }, (_, index) => index).reduce<
		Promise<Uint8Array>
	>(
		(previous, index) => previous.then(() => draw({ index })),
		Promise.resolve(request.rgba)
	);
}
