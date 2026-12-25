import {
	MULTI_INPUT_PRESETS,
	type MultiInputPreset,
} from "./multi-input-presets.js";

interface WindowUs {
	seqIn: number;
	seqOut: number;
	layer: number;
	visible?: boolean;
}

export interface TimelineInput extends WindowUs {
	id: string;
	kind: "video" | "videoAudio" | "image" | "sequence" | "audio" | "effect";
	trimIn: number;
	trimOut: number;
}

interface InputEffect extends WindowUs {
	effectId: string;
	packageHash: string;
	instance: number;
	parentId?: string;
	controls?: Readonly<Record<string, number>>;
}

interface InputSpan extends WindowUs {
	sourceId: string;
	trimIn: number;
	trimOut: number;
	mode: "original" | "offset" | "once" | "loop";
}

const OFFSET_KEYS = [
	"background_animation",
	"distortion",
	"soft",
	"horizontal_chromatic",
	"horizontal_shift",
	"luminance",
	"noise",
	"rotate",
	"sharpen",
];

export function templateSpeed({ ratio = 0.5 }: { ratio?: number }) {
	const value = Math.min(1, Math.max(0, ratio));
	return value < 0.5 ? 0.25 + 1.5 * value : 1 + 6 * (value - 0.5);
}

export const TEMPLATE_PROFILES = MULTI_INPUT_PRESETS.map((preset) => ({
	...preset,
	family: "template" as const,
	kind: "multi-input" as const,
	resourceId: preset.effectId,
	category: "38510",
	vip: true as const,
	slider: "effects_adjust_speed",
	defaultValue: 0.5,
	extraControls:
		preset.fill === "offset"
			? OFFSET_KEYS.slice(0, preset.count - 1).map((suffix, index) => ({
					key:
						"effects_adjust_" +
						(index === 2 && preset.filterStart ? "filter_new" : suffix),
					defaultValue: Number(((index + 1) / preset.count).toFixed(14)),
				}))
			: [],
}));
export type TemplateProfile = (typeof TEMPLATE_PROFILES)[number];

function mainTrack({
	clips,
	effect,
}: {
	clips: readonly TimelineInput[];
	effect: InputEffect;
}): InputSpan[] {
	const media = clips
		.filter(
			(c) =>
				c.visible !== false &&
				c.layer < effect.layer &&
				["video", "videoAudio", "image", "sequence"].includes(c.kind)
		)
		.sort((a, b) => a.layer - b.layer || a.seqIn - b.seqIn);
	const spans: InputSpan[] = [];
	for (const c of media) {
		if (c.layer !== media[0].layer) break;
		const prev = spans.at(-1);
		let seqIn = c.seqIn;
		// The overlap midpoint changes timeline ownership but leaves both source trims intact.
		if (prev && prev.seqOut > seqIn) {
			seqIn = (prev.seqOut + seqIn) / 2;
			prev.seqOut = seqIn;
		}
		spans.push({
			sourceId: c.id,
			layer: c.layer,
			seqIn,
			seqOut: c.seqOut,
			trimIn: c.trimIn,
			trimOut: c.trimOut,
			mode: "original",
		});
	}
	return spans;
}

interface BuildContext {
	main: InputSpan[];
	effect: InputEffect;
	preset: MultiInputPreset;
	baseLayer: number;
}

function offsetSlots({
	main,
	effect,
	preset,
	baseLayer,
}: BuildContext): InputSpan[][] {
	const guard = preset.guardUs ?? 0;
	const lastOut = main[main.length - 1].seqOut;
	const slots = [main];
	for (let slot = 1; slot < preset.count; slot++) {
		const key =
			slot === 3 && preset.filterStart ? "filter_new" : OFFSET_KEYS[slot - 1];
		const fraction =
			effect.controls?.["effects_adjust_" + key] ?? slot / preset.count;
		// Legacy offsets are fractions of the absolute end of the last clip.
		if (fraction < 0) throw new Error("Invalid input offset");
		const start = (fraction >= 1 ? 0.9999 : fraction) * lastOut;
		const end = start + (effect.seqOut - effect.seqIn);
		const offset = effect.seqIn - start;
		const matches = main.filter(
			(c) => c.seqIn + guard < end && c.seqOut - guard > start
		);
		slots.push(
			matches.map((c, index) => {
				const left = c.seqIn + offset;
				const right = c.seqOut + offset;
				return {
					sourceId: c.sourceId,
					mode: "offset",
					layer: baseLayer + slot,
					seqIn: Math.max(effect.seqIn, left),
					seqOut:
						index === matches.length - 1
							? effect.seqOut
							: Math.min(effect.seqOut, right),
					trimIn: c.trimIn + Math.max(0, effect.seqIn - left),
					trimOut: c.trimOut - Math.max(0, right - effect.seqOut),
				};
			})
		);
	}
	return slots;
}

function partitionSlots({
	main,
	effect,
	preset,
	baseLayer,
}: BuildContext): InputSpan[][] {
	const slots: InputSpan[][] = [];
	const share = Math.floor(preset.count / main.length);
	const extra = preset.count % main.length;
	for (const [index, clip] of main.entries()) {
		const parts = share + Number(index < extra);
		if (!parts) break;
		const duration = clip.trimOut - clip.trimIn;
		for (let part = 0; part < parts; part++) {
			slots.push([
				{
					sourceId: clip.sourceId,
					layer: baseLayer + slots.length,
					mode: preset.fill,
					seqIn: effect.seqIn,
					seqOut: effect.seqOut,
					trimIn: clip.trimIn + (part / parts) * duration,
					trimOut: clip.trimIn + ((part + 1) / parts) * duration,
				},
			]);
		}
	}
	return slots;
}

function validateWindow({ span }: { span: WindowUs }) {
	if (
		!Number.isSafeInteger(span.layer) ||
		!Number.isSafeInteger(span.seqIn) ||
		!Number.isSafeInteger(span.seqOut) ||
		span.seqOut <= span.seqIn
	)
		throw new Error("Invalid input timeline range");
}

function activeSpan({ spans, timeUs }: { spans: InputSpan[]; timeUs: number }) {
	for (let i = spans.length - 1; i >= 0; i--) {
		const span = spans[i];
		if (span.seqIn <= timeUs && timeUs < span.seqOut) return span;
	}
	return null;
}

export function planMultiInput({
	effect,
	clips,
}: {
	effect: InputEffect;
	clips: readonly TimelineInput[];
}) {
	const preset = MULTI_INPUT_PRESETS.find(
		(p) =>
			p.effectId === effect.effectId && p.packageHash === effect.packageHash
	);
	if (!preset) throw new Error("Unsupported multi-input template revision");
	validateWindow({ span: effect });
	if (
		!Number.isSafeInteger(effect.instance) ||
		effect.instance < 0 ||
		!Number.isSafeInteger(2_000_000 + effect.instance * 1000 + preset.count) ||
		!Object.values(effect.controls ?? {}).every(Number.isFinite) ||
		effect.parentId === ""
	)
		throw new Error("Invalid template parameters");
	const ids = new Map<string, TimelineInput>();
	for (const clip of clips) {
		validateWindow({ span: clip });
		if (
			!clip.id ||
			ids.has(clip.id) ||
			!Number.isSafeInteger(clip.trimIn) ||
			!Number.isSafeInteger(clip.trimOut) ||
			clip.trimIn > clip.trimOut
		)
			throw new Error("Invalid media input");
		ids.set(clip.id, clip);
	}
	const speed = templateSpeed({ ratio: effect.controls?.effects_adjust_speed });
	const legacy = preset.fill === "offset";
	const parent = effect.parentId;
	const main =
		effect.visible === false || parent !== undefined
			? []
			: mainTrack({ clips, effect });
	const baseLayer = 1_000_000 + effect.instance * 1000;
	const ctx = { main, effect, preset, baseLayer };
	let slots: InputSpan[][] = [];
	if (main.length) slots = legacy ? offsetSlots(ctx) : partitionSlots(ctx);
	if (
		effect.visible !== false &&
		parent !== undefined &&
		(legacy || ids.has(parent))
	) {
		const source = ids.get(parent);
		slots = Array.from({ length: preset.count }, () => [
			{
				sourceId: parent,
				mode: "original",
				seqIn: effect.seqIn,
				seqOut: effect.seqOut,
				trimIn: source?.trimIn ?? 0,
				trimOut: source?.trimOut ?? 0,
				layer: source?.layer ?? effect.layer,
			},
		]);
	}
	const overlay = preset.overlay
		? {
				...preset.overlay,
				layer: baseLayer + 1_000_000,
				seqIn: effect.seqIn,
				seqOut: effect.seqIn + preset.overlay.durationUs,
			}
		: null;
	const { seqIn, seqOut } = effect;
	const sample = ({ timeUs }: { timeUs: number }) => {
		if (!Number.isFinite(timeUs)) throw new Error("Invalid template timestamp");
		if (timeUs < seqIn || timeUs >= seqOut)
			return { inputs: [], hiddenIds: [] };
		const inputs = slots.map((spans) => activeSpan({ spans, timeUs }));
		const current = activeSpan({ spans: main, timeUs });
		return { inputs, hiddenIds: !legacy && current ? [current.sourceId] : [] };
	};
	return {
		slots,
		overlay,
		speed,
		hideInputs: legacy && parent === undefined,
		// Configured clone templates retain the host’s default even with useFrameOrigin=false.
		frameOrigin:
			!legacy || (effect.controls?.effects_adjust_intensity ?? 1) < 0.5,
		sample,
	};
}
