const MAX_PROJECT_WAIT_MS = 300_000;

/** Allow creation and open confirmations to travel back through IPC and HTTP. */
export function navigationTimeouts({ timeoutMs }: { timeoutMs?: unknown }) {
	const renderer =
		typeof timeoutMs === "number" && Number.isFinite(timeoutMs) && timeoutMs > 0
			? Math.min(MAX_PROJECT_WAIT_MS, Math.ceil(timeoutMs))
			: 20_000;
	return {
		renderer,
		http: renderer + 5_000,
		main: renderer + 6_000,
		utility: renderer + 7_000,
		client: renderer + 10_000,
	};
}

export const NAVIGATION_TIMEOUT_MS = navigationTimeouts({}).http;
// The socket deadline is selected before the request body is available.
export const PROJECT_REQUEST_TIMEOUT_MS = navigationTimeouts({
	timeoutMs: MAX_PROJECT_WAIT_MS,
}).client;
