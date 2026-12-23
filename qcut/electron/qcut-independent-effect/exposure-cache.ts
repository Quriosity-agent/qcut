import { historyStep } from "./seek-graph.js";
import type { EffectSession } from "./session.js";

// A shutter holds the entire rendered exposure, including its grain and border.
export function holdExposure({
	session,
	signal,
	frameRate,
	captureKey,
}: {
	session: EffectSession;
	signal: AbortSignal;
	frameRate: number;
	captureKey: (frame: { seconds: number; duration: number }) => number;
}): EffectSession {
	const step = historyStep({ frameRate });
	let previous: { key: number; output: Uint8Array } | undefined;
	let closed = false,
		drawing = false;
	return {
		async draw(frame) {
			signal.throwIfAborted();
			if (closed || drawing) throw new Error("Unavailable exposure session.");
			const key = captureKey(frame);
			if (!Number.isSafeInteger(key)) throw new Error("Invalid capture key.");
			if (previous && frame.input.byteLength !== previous.output.byteLength)
				throw new Error("Invalid exposure frame size.");
			const continuous = step(frame) !== 0 && frame.seconds !== 0;
			if (continuous && previous?.key === key)
				return Buffer.from(previous.output);
			previous = undefined;
			drawing = true;
			try {
				const output = await session.draw(frame);
				signal.throwIfAborted();
				if (closed) throw new Error("Exposure session closed.");
				previous = { key, output: Buffer.from(output) };
				return output;
			} finally {
				drawing = false;
			}
		},
		close() {
			previous = undefined;
			closed = true;
			return session.close();
		},
	};
}
