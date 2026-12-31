import { useEffect, useRef, useState } from "react";
import {
	normalizeTrackedLegs,
	type MediaPortraitAdjustments,
	type TrackedLegs,
} from "@qcut/editor-core";
import { Button } from "@/components/ui/button";
import { NumberControl } from "../visual-property-controls";
import { TrackedLegPicker, type TrackedLegSource } from "./tracked-leg-picker";

function isSliderEdit({ target, key }: React.KeyboardEvent) {
	return (
		target instanceof HTMLElement &&
		target.getAttribute("role") === "slider" &&
		(key.startsWith("Arrow") ||
			["Home", "End", "PageUp", "PageDown"].includes(key))
	);
}

export function TrackedLegControls({
	source,
	adjustments,
	locale,
	onChange,
	onInteractionStart,
	onInteractionEnd,
}: {
	source?: TrackedLegSource;
	adjustments: MediaPortraitAdjustments;
	locale: string;
	onChange: (adjustments: MediaPortraitAdjustments) => void;
	onInteractionStart: () => void;
	onInteractionEnd: () => void;
}) {
	const zh = locale === "zh";
	const track = adjustments.trackedLegs;
	const [picking, setPicking] = useState(false);
	const [importing, setImporting] = useState(false);
	const [error, setError] = useState("");
	const fileInput = useRef<HTMLInputElement>(null);
	const disabled = importing || !adjustments.enabled;

	const commit = (trackedLegs?: TrackedLegs) => {
		const { trackedLegs: _previous, ...rest } = adjustments;
		onInteractionStart();
		try {
			onChange(trackedLegs ? { ...rest, trackedLegs } : rest);
			setError("");
		} finally {
			onInteractionEnd();
		}
	};
	// Import and motion analysis can outlive a change to another portrait setting.
	const latest = useRef<typeof commit | null>(null);
	useEffect(() => {
		latest.current = commit;
		return () => {
			latest.current = null;
		};
	});

	const importTrack = async ({ file }: { file: File }) => {
		setImporting(true);
		setError("");
		try {
			if (file.size > 16 * 1024 * 1024) throw new Error("Invalid file size");
			const next = normalizeTrackedLegs({
				trackedLegs: JSON.parse(await file.text()),
			});
			if (!next) throw new Error("Invalid leg track");
			latest.current?.(next);
		} catch {
			setError(
				zh
					? "请导入有效的双腿轨迹 JSON 文件"
					: "Choose a valid leg track JSON file"
			);
		} finally {
			setImporting(false);
		}
	};

	return (
		<div
			className="space-y-3 rounded-sm border border-border/70 p-2.5"
			data-testid="portrait-tracked-legs"
		>
			<div className="flex items-center justify-between gap-2 text-xs font-medium">
				<span>{zh ? "双腿跟踪" : "Leg tracking"}</span>
				{track && (
					<span className="text-muted-foreground">
						{track.frames.length}
						{zh ? " 帧" : " frames"}
					</span>
				)}
			</div>
			<p className="text-[11px] text-muted-foreground">
				{zh
					? "在片段首帧标记双腿，或导入轨迹。调节强度会复用轨迹，无需安装模型。"
					: "Mark both legs on the first frame or import a track. Both sliders reuse the track. No models required."}
			</p>
			<div className="flex flex-wrap gap-1">
				<Button
					type="button"
					size="sm"
					data-testid="tracked-legs-mark"
					disabled={disabled || !source}
					onClick={() => setPicking(true)}
					onKeyDown={(event) => event.stopPropagation()}
				>
					{zh ? "标记双腿" : "Mark legs"}
				</Button>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={disabled}
					onClick={() => fileInput.current?.click()}
					onKeyDown={(event) => event.stopPropagation()}
				>
					{zh ? "导入轨迹" : "Import track"}
				</Button>
				<input
					hidden
					type="file"
					accept=".json,application/json"
					aria-label={zh ? "双腿轨迹 JSON" : "Leg track JSON"}
					data-testid="tracked-legs-import"
					ref={fileInput}
					disabled={disabled}
					onChange={(event) => {
						const file = event.currentTarget.files?.[0];
						event.currentTarget.value = "";
						if (file) void importTrack({ file });
					}}
				/>
				{track && (
					<Button
						type="button"
						size="sm"
						variant="text"
						disabled={importing}
						onClick={() => commit()}
						onKeyDown={(event) => event.stopPropagation()}
					>
						{zh ? "移除轨迹" : "Remove"}
					</Button>
				)}
			</div>
			{error && (
				<p role="alert" className="text-xs text-destructive">
					{error}
				</p>
			)}
			{track &&
				(["slim", "lengthen"] as const).map((key) => (
					<div
						key={key}
						data-testid={`tracked-legs-${key}`}
						onKeyDownCapture={(event) => {
							if (!event.repeat && isSliderEdit(event)) onInteractionStart();
						}}
						onKeyUpCapture={(event) => {
							if (isSliderEdit(event)) onInteractionEnd();
						}}
					>
						<NumberControl
							label={
								key === "slim"
									? zh
										? "动态瘦腿"
										: "Slim legs"
									: zh
										? "动态长腿"
										: "Lengthen legs"
							}
							min={0}
							max={100}
							value={track[key]}
							disabled={disabled}
							onChange={(value) =>
								onChange({
									...adjustments,
									trackedLegs: {
										...track,
										[key]: Math.min(100, Math.max(0, value)),
									},
								})
							}
							onInteractionStart={onInteractionStart}
							onInteractionEnd={onInteractionEnd}
						/>
					</div>
				))}
			{picking && source && adjustments.enabled && (
				<TrackedLegPicker
					source={source}
					zh={zh}
					onClose={() => setPicking(false)}
					onTracked={(frames) => {
						latest.current?.({
							frames,
							slim: track?.slim ?? 45,
							lengthen: track?.lengthen ?? 35,
						});
						setPicking(false);
					}}
				/>
			)}
		</div>
	);
}
