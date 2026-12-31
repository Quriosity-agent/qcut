/** Allow open confirmations to travel back through IPC and HTTP even on a slow volume. */
export function navigationTimeouts({ timeoutMs }: { timeoutMs?: unknown }) {
	const renderer =
		typeof timeoutMs === "number" && Number.isFinite(timeoutMs) && timeoutMs > 0
			? Math.min(300_000, Math.ceil(timeoutMs))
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
