import { localLegsOnly } from "@/lib/portrait/tracked-leg-render";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	INDEPENDENT_MANUAL_BODY_LABELS,
	type IndependentPortraitIssue,
	independentPortraitRequest,
} from "@/lib/portrait/independent-portrait-adjustments";
import type {
	BeautyLabIndependentStatus,
	JianyingPortraitAdjustmentStatus,
} from "@/types/electron";
import type { MediaPortraitAdjustments } from "@/types/timeline";

const SCOPE_LABELS = {
	faces: { zh: "单人或分人物设置", en: "per-person settings" },
	"manual-retouch": { zh: "手动精修", en: "manual retouch" },
	"skin-tone": { zh: "肤色资源", en: "skin tone resources" },
} as const;

function issueText({
	issue,
	nativeStatus,
	isZh,
}: {
	issue: IndependentPortraitIssue;
	nativeStatus: JianyingPortraitAdjustmentStatus | null;
	isZh: boolean;
}) {
	if (issue.code === "scope") {
		const names = issue.selections.map((selection) =>
			isZh ? SCOPE_LABELS[selection].zh : SCOPE_LABELS[selection].en
		);
		return isZh
			? `自研只对全部人脸统一处理，请清除：${names.join("、")}`
			: `Independent processes all faces alike; clear: ${names.join(", ")}`;
	}
	const names = issue.selections.map((selection) => {
		const tool = INDEPENDENT_MANUAL_BODY_LABELS[selection];
		if (tool) return isZh ? tool.zh : tool.en;
		const named =
			nativeStatus?.catalog.find((control) => control.key === selection) ??
			nativeStatus?.makeupCards.find((card) => card.id === selection);
		if (!named) return selection;
		return isZh ? named.titleZh : named.titleEn;
	});
	return isZh
		? `自研不支持：${names.join("、")}。预览和导出会报错，不会改用原生。`
		: `Not supported by independent: ${names.join(", ")}. Preview and export fail instead of using native.`;
}

/**
 * Chooses which engine processes the clip's portrait edits. Independent
 * runs without the native runtime but needs seconds per frame, so the
 * panel says what that means for playback and export, and lists edits the
 * engine cannot run instead of quietly rendering them natively.
 */
export function PortraitEngineControl({
	adjustments,
	nativeStatus,
	independentStatus,
	independentError,
	disabled,
	locale,
	onChange,
}: {
	adjustments: MediaPortraitAdjustments;
	nativeStatus: JianyingPortraitAdjustmentStatus | null;
	independentStatus: BeautyLabIndependentStatus | null;
	independentError: string | null;
	disabled: boolean;
	locale: string;
	onChange: (adjustments: MediaPortraitAdjustments) => void;
}) {
	const isZh = locale === "zh";
	const independent = adjustments.engine === "independent";
	const status = independentStatus;
	const local = localLegsOnly({ adjustments });
	const statusError =
		independentError === "Requires QCut Desktop" && isZh
			? "需要 QCut 桌面版"
			: independentError;
	const converted =
		independent && status?.available
			? independentPortraitRequest({ adjustments, support: status })
			: null;
	const issue = converted && "issue" in converted ? converted.issue : null;
	const runtimeMessage = statusError
		? statusError
		: status
			? status.available
				? null
				: status.message
			: isZh
				? "正在检查自研引擎…"
				: "Checking independent engine…";

	return (
		<div className="space-y-2" data-testid="portrait-engine-control">
			<div className="flex items-center justify-between gap-2">
				<span className="text-xs">{isZh ? "处理引擎" : "Engine"}</span>
				<Select
					value={independent ? "independent" : "native"}
					disabled={disabled}
					onValueChange={(next) => {
						const { engine: _engine, ...rest } = adjustments;
						onChange(
							next === "independent" ? { ...rest, engine: "independent" } : rest
						);
					}}
				>
					<SelectTrigger
						className="h-8 w-32 text-xs"
						aria-label={isZh ? "美颜处理引擎" : "Portrait engine"}
						data-testid="portrait-engine-select"
					>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="native">{isZh ? "原生" : "Native"}</SelectItem>
						<SelectItem value="independent">
							{isZh ? "自研" : "Independent"}
						</SelectItem>
					</SelectContent>
				</Select>
			</div>
			{independent ? (
				<div className="space-y-1 rounded-sm border border-border/70 bg-muted/30 px-2.5 py-2 text-[11px] text-muted-foreground">
					<p data-testid="portrait-engine-note">
						{local
							? isZh
								? "双腿跟踪在本机运行。拖动滑杆即可预览，导出沿用片段上的轨迹。"
								: "Leg tracking runs locally. Adjust either slider to preview. Export uses the same clip track."
							: isZh
								? "首次处理需要初始化；后续帧复用已加载的引擎，耗时取决于尺寸和调节项。暂停后显示处理结果；支持的工程可开启“准备效果预览”分段播放效果，开启后调参会自动更新当前位置。导出逐帧处理并复用已缓存的帧。暂停预览最长边 1920；导出可保留 1080p 和 4K 横竖屏处理尺寸，超过最长边 4096 或 829 万像素时按比例缩小处理。"
								: "The first frame initializes the engine; later frames reuse it. Processing time depends on dimensions and edits. Paused frames show the result. Supported projects can prepare effect playback in segments; parameter changes then automatically update the current position. Export processes each frame and reuses cached results. Paused previews use up to 1920 px on the longest edge. Export retains landscape and portrait 1080p and 4K processing dimensions; larger frames are fitted within 4096 px and 8.29 MP."}
					</p>
					{runtimeMessage && !local ? (
						<p
							className="text-amber-600 dark:text-amber-400"
							data-testid="portrait-engine-runtime"
						>
							{runtimeMessage}
						</p>
					) : null}
					{issue ? (
						<p
							className="text-amber-600 dark:text-amber-400"
							data-testid="portrait-engine-issue"
						>
							{issueText({ issue, nativeStatus, isZh })}
						</p>
					) : null}
				</div>
			) : null}
		</div>
	);
}
