import { FilterResponseBuffer } from "./response-buffer.js";

const READY = Buffer.from("QMASKRDY");
const RESET = Buffer.from("QMASKRST");
const BOOTSTRAP_MS = 480_000;
const RESET_MS = 2_000;

// Control replies never overlap an image. Wait for the exact acknowledgement
// before sending pixels or exposing a previous sequence's process to a new owner.
export function portraitWorkerControl({
	stop,
	timeoutMs,
}: {
	stop: (error: Error) => void;
	timeoutMs?: number;
}) {
	const replies = new FilterResponseBuffer({ maximumBytes: READY.length });
	let pending:
		| {
				marker: Buffer;
				resolve: () => void;
				reject: (error: Error) => void;
				timer: NodeJS.Timeout;
		  }
		| undefined;

	function expectReply({ marker, limit }: { marker: Buffer; limit: number }) {
		if (pending) throw new Error("Portrait worker control is busy.");
		return new Promise<void>((resolve, reject) => {
			const phase = marker === READY ? "startup" : "reset";
			const timer = setTimeout(
				() => stop(new Error(`Independent portrait ${phase} timed out.`)),
				limit
			);
			timer.unref();
			pending = { marker, resolve, reject, timer };
		});
	}

	const ready = expectReply({
		marker: READY,
		limit: timeoutMs ?? BOOTSTRAP_MS,
	});
	// A catalog warmup may be disposed before it ever receives a render request.
	void ready.catch(() => {});

	return {
		ready,
		get busy() {
			return Boolean(pending);
		},
		receive({ chunk }: { chunk: Buffer }) {
			if (!pending) return false;
			replies.append({ chunk });
			const ack = replies.read({ size: pending.marker.length });
			if (!ack) return true;
			if (!ack.equals(pending.marker))
				throw new Error("Invalid portrait worker acknowledgement.");
			clearTimeout(pending.timer);
			pending.resolve();
			pending = undefined;
			return true;
		},
		reset() {
			return expectReply({ marker: RESET, limit: RESET_MS });
		},
		fail({ error }: { error: Error }) {
			if (!pending) return;
			clearTimeout(pending.timer);
			pending.reject(error);
			pending = undefined;
		},
	};
}
