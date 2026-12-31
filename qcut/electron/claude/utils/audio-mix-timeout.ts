import type { ClaudeAudioMixRequest } from "../../types/claude-audio-mix-api";

export const AUDIO_MIX_RENDER_TIMEOUT_MS = 3_600_000;

export function audioMixTimeouts({
	action,
}: Pick<ClaudeAudioMixRequest, "action">) {
	const job = action === "measure-loudness" || action === "render-stems";
	// Track changes acknowledge the saved mix. Only asynchronous renders
	// can outlive the synchronous HTTP client's 30 second deadline.
	const renderer = job ? AUDIO_MIX_RENDER_TIMEOUT_MS : 20_000;
	return {
		renderer,
		utility: renderer + 5_000,
		message:
			job || action === "get"
				? "Timeout waiting for mixer result"
				: "Timed out confirming the mixer change. Check editor:mix:export before retrying.",
	};
}
