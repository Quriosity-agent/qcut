import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioPreviewState } from "../audio-preview-state";
import {
	createDefaultMediaAudioSettings,
	FLAT_CUTOFF_Q_DB,
} from "../audio-properties";

const formantMocks = vi.hoisted(() => ({
	construct: vi.fn(),
	register: vi.fn(() => Promise.resolve()),
}));

const audioMixMocks = vi.hoisted(() => ({
	getContext: vi.fn(),
	getTrackInput: vi.fn(),
	resume: vi.fn(() => Promise.resolve()),
}));

vi.mock("@soundtouchjs/formant-correction-worklet", () => {
	const parameter = () => ({
		value: 0,
		cancelScheduledValues: vi.fn(),
		setTargetAtTime: vi.fn(),
	});

	class MockFormantCorrectionNode {
		static register = formantMocks.register;
		connect = vi.fn();
		formantStrength = parameter();
		pitchSemitones = parameter();
		playbackRate = parameter();

		constructor() {
			formantMocks.construct();
		}
	}

	return { FormantCorrectionNode: MockFormantCorrectionNode };
});

vi.mock("@soundtouchjs/formant-correction-worklet/processor?url", () => ({
	default: "mock-formant-processor.js",
}));

vi.mock("../audio-mix-engine", () => ({
	getAudioMixContext: audioMixMocks.getContext,
	getAudioTrackInput: audioMixMocks.getTrackInput,
	resumeAudioMixEngine: audioMixMocks.resume,
}));

import { acquireMediaAudioPreview } from "../media-audio-preview-graph";

function audioParameter(): AudioParam {
	return {
		value: 0,
		cancelScheduledValues: vi.fn(),
		setTargetAtTime: vi.fn(),
	} as unknown as AudioParam;
}

function audioNode({
	parameters = {},
}: {
	parameters?: Record<string, AudioParam>;
} = {}): AudioNode & Record<string, AudioParam> {
	return {
		connect: vi.fn(),
		disconnect: vi.fn(),
		...parameters,
	} as unknown as AudioNode & Record<string, AudioParam>;
}

function audioContext(): AudioContext {
	return {
		currentTime: 0,
		sampleRate: 48_000,
		createMediaElementSource: vi.fn(() => audioNode()),
		createGain: vi.fn(() =>
			audioNode({ parameters: { gain: audioParameter() } })
		),
		createBiquadFilter: vi.fn(() =>
			audioNode({
				parameters: {
					frequency: audioParameter(),
					gain: audioParameter(),
					Q: audioParameter(),
				},
			})
		),
		createDynamicsCompressor: vi.fn(() =>
			audioNode({
				parameters: {
					attack: audioParameter(),
					knee: audioParameter(),
					ratio: audioParameter(),
					release: audioParameter(),
					threshold: audioParameter(),
				},
			})
		),
		createConvolver: vi.fn(() => audioNode()),
		createDelay: vi.fn(() =>
			audioNode({ parameters: { delayTime: audioParameter() } })
		),
		createStereoPanner: vi.fn(() =>
			audioNode({ parameters: { pan: audioParameter() } })
		),
	} as unknown as AudioContext;
}

function previewState({
	pitchEnabled = false,
	semitones = 0,
}: {
	pitchEnabled?: boolean;
	semitones?: number;
} = {}): AudioPreviewState {
	const settings = createDefaultMediaAudioSettings();
	settings.pitch = {
		...settings.pitch,
		enabled: pitchEnabled,
		semitones,
	};
	return {
		settings,
		outputGain: 1,
		pan: 0,
		localTime: 0,
		duration: 10,
	};
}

function acquireGraph({
	mediaElement,
	trackId = "audio-track",
}: {
	mediaElement: HTMLMediaElement;
	trackId?: string;
}) {
	const graph = acquireMediaAudioPreview({ mediaElement, trackId });
	if (!graph) throw new Error("Expected the preview graph to be available");
	return graph;
}

describe("media audio preview pitch graph", () => {
	beforeEach(() => {
		vi.clearAllMocks();
		audioMixMocks.getContext.mockReturnValue(audioContext());
		audioMixMocks.getTrackInput.mockReturnValue(audioNode());
	});

	it("gives the pass-through cut filters a flat response", () => {
		const context = audioContext();
		audioMixMocks.getContext.mockReturnValue(context);
		acquireGraph({ mediaElement: document.createElement("audio") });

		const filters = (
			context.createBiquadFilter as unknown as {
				mock: { results: Array<{ value: { type?: string; Q: AudioParam } }> };
			}
		).mock.results.map((result) => result.value);
		const cuts = filters.filter(
			(node) => node.type === "highpass" || node.type === "lowpass"
		);
		// Denoise high and low cut, telephone band high and low cut.
		expect(cuts).toHaveLength(4);
		for (const cut of cuts) expect(cut.Q.value).toBe(FLAT_CUTOFF_Q_DB);
	});

	it("parks the denoise cuts at 0 Hz and Nyquist while denoise is off", () => {
		const context = audioContext();
		audioMixMocks.getContext.mockReturnValue(context);
		const graph = acquireGraph({
			mediaElement: document.createElement("audio"),
		});
		graph.update({ state: previewState() });

		const [denoiseHighpass, denoiseLowpass] = (
			context.createBiquadFilter as unknown as {
				mock: { results: Array<{ value: { frequency: AudioParam } }> };
			}
		).mock.results.map((result) => result.value);
		const applied = (parameter: AudioParam) =>
			(parameter.setTargetAtTime as unknown as { mock: { calls: number[][] } })
				.mock.calls[0]?.[0] ?? parameter.value;
		expect(applied(denoiseHighpass.frequency)).toBe(0);
		expect(applied(denoiseLowpass.frequency)).toBe(24_000);
	});

	it("updates the live plosive filter without switching on broadband denoise", () => {
		const context = audioContext();
		audioMixMocks.getContext.mockReturnValue(context);
		const mediaElement = document.createElement("audio");
		const graph = acquireGraph({ mediaElement });
		const state = previewState();
		state.settings.repair.dePlosive = { enabled: true, amount: 85 };
		graph.update({ state });
		const filter = vi.mocked(context.createBiquadFilter).mock.results[0].value;
		expect(filter.frequency.setTargetAtTime).toHaveBeenCalledWith(
			156,
			expect.any(Number),
			expect.any(Number)
		);
		expect(mediaElement.dataset.audioPreviewEffects).toBe("dePlosive");
		state.settings.repair.dePlosive.enabled = false;
		graph.update({ state });
		expect(filter.frequency.setTargetAtTime).toHaveBeenLastCalledWith(
			0,
			expect.any(Number),
			expect.any(Number)
		);
	});
	it("moves the denoise cuts in from the band edges once denoise is on", () => {
		const context = audioContext();
		audioMixMocks.getContext.mockReturnValue(context);
		const graph = acquireGraph({
			mediaElement: document.createElement("audio"),
		});
		const state = previewState();
		state.settings.denoise = {
			...state.settings.denoise,
			enabled: true,
			amount: 50,
		};
		graph.update({ state });

		const [denoiseHighpass, denoiseLowpass] = (
			context.createBiquadFilter as unknown as {
				mock: { results: Array<{ value: { frequency: AudioParam } }> };
			}
		).mock.results.map((result) => result.value);
		const applied = (parameter: AudioParam) =>
			(parameter.setTargetAtTime as unknown as { mock: { calls: number[][] } })
				.mock.calls[0]?.[0] ?? parameter.value;
		expect(applied(denoiseHighpass.frequency)).toBe(80);
		expect(applied(denoiseLowpass.frequency)).toBe(16_000);
	});

	it("divides Chromium's built-in makeup out after the clip compressor and limiter", () => {
		const context = audioContext();
		audioMixMocks.getContext.mockReturnValue(context);
		const graph = acquireGraph({
			mediaElement: document.createElement("audio"),
		});
		const state = previewState();
		state.settings.compressor = {
			...state.settings.compressor,
			enabled: true,
			thresholdDb: -18,
			ratio: 3,
			makeupGainDb: 4,
		};
		state.settings.limiter = {
			...state.settings.limiter,
			enabled: true,
			ceilingDb: -1,
		};
		graph.update({ state });

		type Node = AudioNode & {
			connect: { mock: { calls: AudioNode[][] } };
			gain: AudioParam;
		};
		const [compressor, limiter] = (
			context.createDynamicsCompressor as unknown as {
				mock: { results: Array<{ value: Node }> };
			}
		).mock.results.map((result) => result.value);
		const compressorMakeup = compressor.connect.mock.calls[0][0] as Node;
		const limiterMakeup = limiter.connect.mock.calls[0][0] as Node;
		// The limiter feeds only its makeup stage; both telephone paths start there.
		expect(limiter.connect.mock.calls).toHaveLength(1);
		const applied = (parameter: AudioParam) =>
			(
				parameter.setTargetAtTime as unknown as { mock: { calls: number[][] } }
			).mock.calls.at(-1)?.[0] ?? Number.NaN;
		const toDb = (gain: number) => 20 * Math.log10(gain);
		// Chromium adds 0.908 dB after this compressor and 0.570 dB after the limiter.
		expect(toDb(applied(compressorMakeup.gain))).toBeCloseTo(4 - 0.908, 2);
		expect(toDb(applied(limiterMakeup.gain))).toBeCloseTo(-0.57, 2);
	});

	it("does not load the pitch worklet for ordinary playback", async () => {
		const mediaElement = document.createElement("audio");
		const graph = acquireGraph({ mediaElement });

		graph.update({ state: previewState() });
		await vi.dynamicImportSettled();

		expect(formantMocks.register).not.toHaveBeenCalled();
		expect(formantMocks.construct).not.toHaveBeenCalled();
		expect(mediaElement.dataset.audioPreviewPitch).toBe("off");
	});

	it("loads and creates pitch processing once when pitch becomes active", async () => {
		const mediaElement = document.createElement("audio");
		const graph = acquireGraph({ mediaElement });
		const pitchedState = previewState({ pitchEnabled: true, semitones: 4 });

		graph.update({ state: pitchedState });
		graph.update({ state: pitchedState });
		expect(mediaElement.dataset.audioPreviewPitch).toBe("loading");

		await vi.dynamicImportSettled();
		await vi.waitFor(() => {
			expect(formantMocks.construct).toHaveBeenCalledTimes(1);
		});

		expect(formantMocks.register).toHaveBeenCalledTimes(1);
		expect(mediaElement.dataset.audioPreviewPitch).toBe("formant");
		expect(mediaElement.dataset.audioPreviewPitchRate).toBe("1.0000");
	});
});
