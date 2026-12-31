import { platform } from "@qcut/platform-core";
import { expandCompoundMediaTracks } from "@/lib/timeline/compound-media";
import { useMediaStore } from "@/stores/media/media-store";
import { useProjectStore } from "@/stores/project-store";
import { useTimelineStore } from "@/stores/timeline/timeline-store";
import { assertRestrictedMediaExportAllowed } from "../../../../../electron/types/restricted-media-export-policy";
import { resolveTimelineRange } from "../../../../../electron/types/timeline-export-range";
import type {
	ClaudeAudioMixRequest,
	ClaudeMixLoudness,
	ClaudeRenderedMixAudio,
} from "../../../../../electron/types/claude-audio-mix-api";
import { encodeAudioBufferAsWav } from "./audio-buffer-wav";
import { renderBrowserTimelineAudio } from "./browser-audio-export";
import { measureMixLoudness } from "./mix-loudness";

type MixReview = Omit<
	Extract<ClaudeAudioMixRequest, { action: "measure-loudness" }>,
	"action" | "projectId"
>;

export async function reviewProjectMix({
	range: requested,
	wavPath,
	reuseRender,
}: MixReview = {}): Promise<{
	loudness: ClaudeMixLoudness;
	audio?: ClaudeRenderedMixAudio;
} | null> {
	const started = performance.now();
	const project = useProjectStore.getState().activeProject;
	const timeline = useTimelineStore.getState();
	const totalDuration = timeline.getTotalDuration();
	const fps = project?.fps ?? 30;
	const snapped = requested
		? resolveTimelineRange({ range: requested, duration: totalDuration, fps })
		: undefined;
	const range = snapped
		? { startTime: snapped.start, endTime: snapped.end }
		: undefined;
	const tracks = expandCompoundMediaTracks({ tracks: timeline.tracks });
	const mediaItems = useMediaStore.getState().mediaItems;
	if (wavPath) {
		const { buildStandaloneAudioPolicyTracks } = await import(
			"@/lib/export/audio-export"
		);
		assertRestrictedMediaExportAllowed({
			mediaItems,
			tracks: buildStandaloneAudioPolicyTracks({ tracks, mediaItems }),
			scope: "timeline",
			operation: "standalone-audio",
		});
	}
	const inputs = {
		tracks,
		mediaItems,
		totalDuration,
		fps,
		audioMix: project?.audioMix,
	};
	const reuse =
		reuseRender && project?.id
			? await mixReuse({ ...inputs, projectId: project.id })
			: undefined;
	let reusedSamples = 0;
	const prepared = performance.now();
	const buffer = await renderBrowserTimelineAudio({
		...inputs,
		range,
		reuse: reuse
			? {
					...reuse,
					onReuse: (samples) => {
						reusedSamples = samples;
					},
				}
			: undefined,
	});
	const mixed = performance.now();
	if (!buffer) return null;
	const loudness = measureMixLoudness({
		channels: Array.from({ length: buffer.numberOfChannels }, (_, channel) =>
			buffer.getChannelData(channel)
		),
		sampleRate: buffer.sampleRate,
	});
	const measured = performance.now();
	const renderStats: NonNullable<ClaudeMixLoudness["renderStats"]> = {
		reuseRequested: !!reuseRender,
		reusedSamples,
		prepareMs: prepared - started,
		mixMs: mixed - prepared,
		measureMs: measured - mixed,
	};
	const result = {
		loudness: { ...loudness, ...(range ? { range } : {}), renderStats },
	};
	if (!wavPath) return result;
	if (useProjectStore.getState().activeProject?.id !== project?.id)
		throw new Error("The project changed while rendering its mix");
	const audio = {
		samples: buffer.length,
		sampleRate: buffer.sampleRate,
		channels: buffer.numberOfChannels,
	};
	if (audio.samples * audio.channels * 4 + 36 > 0xffffffff)
		throw new Error("Mix exceeds the WAV size limit. Select a shorter range.");
	const saved = await platform().files.writeFile(
		wavPath,
		encodeAudioBufferAsWav({ buffer, format: "float32" })
	);
	if (!saved) throw new Error("Could not write the rendered mix");
	renderStats.writeMs = performance.now() - measured;
	return { ...result, audio };
}

async function mixReuse(
	inputs: Parameters<
		typeof import("@/lib/export/export-reuse-revisions").buildReuseRevisions
	>[0]
) {
	const { buildReuseRevisions } = await import(
		"@/lib/export/export-reuse-revisions"
	);
	const keys = await buildReuseRevisions(inputs);
	if (!keys) return;
	const { projectRenderCache } = await import(
		"@/lib/export/export-reuse-cache"
	);
	return {
		cache: projectRenderCache({ projectId: inputs.projectId }),
		audioKey: keys.audioKey,
	};
}

export async function measureProjectMixLoudness() {
	return (await reviewProjectMix())?.loudness ?? null;
}
