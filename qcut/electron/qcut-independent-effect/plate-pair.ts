import type { PlatePreset } from "./plate-presets.js";

interface PlateReader {
	draw: ({
		input,
		seconds,
	}: {
		input: Uint8Array;
		seconds: number;
	}) => Promise<Uint8Array>;
	completion: Promise<void>;
}
type OpenReader = ({ active }: { active: AbortSignal }) => PlateReader;

export function openPlatePair({
	active,
	openBehind,
	openFront,
	combine,
}: {
	active: AbortSignal;
	openBehind: OpenReader;
	openFront: OpenReader;
	combine?: (layers: {
		input: Uint8Array;
		behind: Uint8Array;
		front: Uint8Array;
		seconds: number;
	}) => Uint8Array;
}): PlateReader {
	active.throwIfAborted();
	const controller = new AbortController();
	const signal = AbortSignal.any([controller.signal, active]);
	const behind = openBehind({ active: signal });
	try {
		const front = openFront({ active: signal });
		return {
			completion: Promise.all([behind.completion, front.completion]).then(
				() => {}
			),
			async draw({ input, seconds }) {
				try {
					if (combine) {
						const [mask, image] = await Promise.all([
							behind.draw({ input, seconds }),
							front.draw({ input, seconds }),
						]);
						signal.throwIfAborted();
						return combine({ input, behind: mask, front: image, seconds });
					}
					const background = await behind.draw({ input, seconds });
					signal.throwIfAborted();
					return await front.draw({ input: background, seconds });
				} catch (error) {
					controller.abort();
					throw error;
				}
			},
		};
	} catch (error) {
		controller.abort();
		throw error;
	}
}

export function pairedSettings({
	profile,
	secondaryValue,
	values,
	background,
}: {
	profile: PlatePreset;
	secondaryValue?: number;
	values?: (number | undefined)[];
	background: boolean;
}) {
	if (profile.kind === "floating-text")
		return {
			zoom: 1,
			channelGain: background
				? 1.6 * (secondaryValue ?? 0.5)
				: 2 * (values?.[2] ?? 0.5),
		};
	if (profile.kind === "lucky-crane")
		return {
			zoom: background ? 1 : 2 * (values?.[2] ?? 0.5),
			channelGain: background ? 2 * (secondaryValue ?? 0.5) : 1,
		};
	return { zoom: 1, channelGain: 1 };
}
