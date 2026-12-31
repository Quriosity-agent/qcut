import {
	isRecord,
	type TimelineSnapshot,
} from "../editor-timeline-manifest.js";

interface Box {
	left: number;
	right: number;
	top: number;
	bottom: number;
}
interface Cue {
	elementId: string;
	start: number;
	end: number;
	box?: Box;
}

function boxFor({
	element,
}: {
	element: Record<string, unknown>;
}): Box | undefined {
	const style = isRecord(element.style) ? element.style : {};
	const read = (key: string, fallback = 0) => {
		const n = element[key] ?? style[key];
		return typeof n === "number" && Number.isFinite(n) ? n : fallback;
	};
	const x = read("x");
	const y = read("y");
	const width = read("width");
	const lines = String(element.content ?? element.text ?? "").split(
		"\n"
	).length;
	const height = read("height", read("fontSize") * 1.2 * lines);
	if (!width || !height) return;
	const rotation = (read("rotation") * Math.PI) / 180;
	const c = Math.abs(Math.cos(rotation));
	const s = Math.abs(Math.sin(rotation));
	const dx = (width * c + height * s) / 2;
	const dy = (height * c + width * s) / 2;
	return { left: x - dx, right: x + dx, top: y - dy, bottom: y + dy };
}

function intersects({ a, b }: { a: Box; b: Box }) {
	return (
		a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
	);
}

/** Layout hints only. Animated and wrapped text still need a frame check. */
export function auditTimelineText({
	timeline,
	start,
	duration,
}: {
	timeline: TimelineSnapshot & {
		width?: number;
		height?: number;
		duration?: number;
	};
	start: number;
	duration: number;
}) {
	const cues: Cue[] = [];
	const canvasWidth = timeline.width ?? 0;
	const canvasHeight = timeline.height ?? 0;
	const outOfBounds: string[] = [];
	const timing: string[] = [];
	for (const track of timeline.tracks) {
		if (track.hidden) continue;
		for (const element of track.elements) {
			if (
				(element.type !== "text" && element.type !== "captions") ||
				element.hidden ||
				element.opacity === 0
			)
				continue;
			const from = Number(element.startTime);
			const to = Number(element.endTime ?? from + Number(element.duration));
			if (
				!Number.isFinite(from) ||
				!Number.isFinite(to) ||
				from < 0 ||
				to <= from ||
				(timeline.duration !== undefined && to > timeline.duration + 0.001)
			) {
				timing.push(element.id);
				continue;
			}
			if (to <= start || from >= start + duration) continue;
			const box = boxFor({ element });
			if (
				box &&
				canvasWidth &&
				canvasHeight &&
				(box.left < -canvasWidth / 2 ||
					box.right > canvasWidth / 2 ||
					box.top < -canvasHeight / 2 ||
					box.bottom > canvasHeight / 2)
			)
				outOfBounds.push(element.id);
			cues.push({ elementId: element.id, start: from, end: to, box });
		}
	}
	cues.sort((a, b) => a.start - b.start);
	const overlaps: Array<{ ids: string[]; start: number; end: number }> = [];
	let active: Cue[] = [];
	for (const cue of cues) {
		active = active.filter((a) => a.end > cue.start + 1e-6);
		for (const prev of active) {
			if (overlaps.length >= 64) break;
			if (prev.box && cue.box && intersects({ a: prev.box, b: cue.box }))
				overlaps.push({
					ids: [prev.elementId, cue.elementId],
					start: Math.max(cue.start, start),
					end: Math.min(prev.end, cue.end, start + duration),
				});
		}
		if (overlaps.length >= 64) break;
		active.push(cue);
	}
	return {
		cues: cues.length,
		estimatedBoxes: cues.filter((c) => c.box).length,
		timing,
		outOfBounds,
		overlaps,
		overlapLimitReached: overlaps.length >= 64,
	};
}
