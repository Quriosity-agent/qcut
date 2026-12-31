export interface ClipLowCutSettings {
	dePlosive?: { enabled: boolean; amount: number };
}

/** The same second-order low cut in the live, offline and FFmpeg graphs. */
export function plosiveCutoffHz({
	repair,
}: {
	repair?: ClipLowCutSettings;
}): number {
	const filter = repair?.dePlosive;
	if (
		filter?.enabled !== true ||
		!Number.isFinite(filter.amount) ||
		filter.amount <= 0
	)
		return 0;
	// The slider covers the low-frequency energy from air hitting a microphone.
	return Math.round(20 + 1.6 * Math.min(100, filter.amount));
}
