import type { MediaAudioSettings } from "@/types/timeline";
import { plosiveCutoffHz } from "../../../../../electron/types/clip-low-cut";

export function clipFilterCuts({
	settings,
	nyquist,
}: {
	settings: MediaAudioSettings;
	nyquist: number;
}) {
	const amount = settings.denoise.enabled ? settings.denoise.amount / 100 : 0;
	const plosiveHz = plosiveCutoffHz({ repair: settings.repair });
	// Parking the filters at 0 and Nyquist gives a neutral response. The stronger
	// low cut wins when rumble suppression and realtime denoising are both active.
	return {
		highpass: Math.max(plosiveHz, amount > 0 ? 20 + amount * 120 : 0),
		lowpass: amount > 0 ? Math.min(nyquist, 22000 - amount * 12000) : nyquist,
		plosiveHz,
	};
}
