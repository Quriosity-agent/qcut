import { useId, useRef, useState } from "react";
import {
	Captions,
	FileAudio,
	FileImage,
	FileVideo,
	Loader2,
} from "lucide-react";
import type {
	StudioAssetNode,
	StudioAssetVersion,
	StudioSubtitle,
} from "../../../../../../../../electron/ai-studio/contract";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useTranslation } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const TYPE_ICONS = {
	image: FileImage,
	video: FileVideo,
	audio: FileAudio,
} as const;

function SubtitleRow({ subtitle }: { subtitle: StudioSubtitle }) {
	const { t } = useTranslation();
	const { available, file, language, role } = subtitle;
	const source = [t("studioAssets.subtitleSource"), language]
		.filter(Boolean)
		.join(" · ");
	const spoken =
		role === "source"
			? source
			: (language ?? t("studioAssets.subtitleUnknown"));
	return (
		<li
			className="flex min-w-0 items-center gap-1.5"
			data-testid="studio-assets-subtitle"
		>
			<Captions aria-hidden className="size-3 shrink-0" />
			<span className="max-w-[50%] shrink-0 truncate" title={spoken}>
				{spoken}
			</span>
			<span className="min-w-0 truncate font-mono" title={file}>
				{file}
			</span>
			{!available && (
				<span className="shrink-0 text-amber-500">
					{t("studioAssets.subtitleMissing")}
				</span>
			)}
		</li>
	);
}

export function AssetVersionInfo({
	version,
	radioId,
	detailsId,
}: {
	version: StudioAssetVersion;
	/** Makes the first line the label of this radio. */
	radioId?: string;
	detailsId?: string;
}) {
	const { locale, t } = useTranslation();
	const { assetId, category, createdAt, mediaId, mediaName, resultIndex } =
		version;
	const Icon = TYPE_ICONS[version.type];
	const name = version.label || version.name || mediaName || assetId;
	const created = createdAt ? new Date(createdAt) : undefined;
	const hasDate = created !== undefined && !Number.isNaN(created.getTime());
	const heading = (
		<>
			<Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
			{resultIndex !== undefined && (
				<span className="shrink-0 font-medium">
					{t("studioAssets.result", { index: resultIndex })}
				</span>
			)}{" "}
			<span
				className="min-w-0 truncate"
				title={[...new Set([name, mediaName])].filter(Boolean).join(" · ")}
			>
				{name}
			</span>
		</>
	);
	const headingClass = "flex min-w-0 items-center gap-1.5 text-sm";
	return (
		<div className="min-w-0 flex-1 space-y-1">
			{radioId ? (
				<label
					htmlFor={radioId}
					className={cn(
						headingClass,
						mediaId === null
							? "cursor-not-allowed text-muted-foreground"
							: "cursor-pointer"
					)}
				>
					{heading}
				</label>
			) : (
				<p className={headingClass}>{heading}</p>
			)}
			<div id={detailsId} className="space-y-1 text-xs text-muted-foreground">
				<p className="flex flex-wrap gap-x-2">
					<span>
						{t(
							category === "upload"
								? "studioAssets.upload"
								: "studioAssets.generated"
						)}
					</span>
					{hasDate && (
						<time dateTime={created.toISOString()}>
							{created.toLocaleString(locale)}
						</time>
					)}
					{mediaId === null && (
						<span className="text-amber-500">
							{t("studioAssets.notImported")}
						</span>
					)}
				</p>
				{version.subtitles.length > 0 && (
					<ul aria-label={t("studioAssets.subtitles")} className="space-y-0.5">
						{version.subtitles.map((subtitle) => (
							<SubtitleRow
								key={`${subtitle.assetId}:${subtitle.file}`}
								subtitle={subtitle}
							/>
						))}
					</ul>
				)}
			</div>
		</div>
	);
}

export function AssetNode({
	node,
	select,
}: {
	node: StudioAssetNode;
	select: (choice: { nodeId: string; assetId: string }) => Promise<void>;
}) {
	const { t } = useTranslation();
	const id = useId();
	const pending = useRef(false);
	const [saving, setSaving] = useState(false);
	const [failed, setFailed] = useState(false);
	const { nodeId, selection, versions } = node;
	const title = node.label || nodeId;

	async function choose({ assetId }: { assetId: string }) {
		if (pending.current) return;
		pending.current = true;
		setSaving(true);
		setFailed(false);
		try {
			await select({ nodeId, assetId });
		} catch {
			setFailed(true);
		} finally {
			pending.current = false;
			setSaving(false);
		}
	}

	return (
		<section
			aria-labelledby={`${id}-title`}
			className="min-w-0 space-y-2 p-3"
			data-testid="studio-assets-node"
		>
			<div className="flex min-w-0 items-center gap-2">
				<h4
					id={`${id}-title`}
					className="min-w-0 truncate text-sm font-medium"
					title={title}
				>
					{title}
				</h4>
				{saving && (
					<Loader2 aria-hidden className="size-3.5 shrink-0 animate-spin" />
				)}
			</div>
			{selection.state !== "selected" && (
				<p
					id={`${id}-state`}
					className={cn(
						"text-xs text-muted-foreground",
						selection.state === "unavailable" && "text-amber-500"
					)}
				>
					{t(
						selection.state === "unavailable"
							? "studioAssets.unavailable"
							: "studioAssets.noChoice"
					)}
				</p>
			)}
			<RadioGroup
				value={selection.state === "selected" ? selection.assetId : ""}
				onValueChange={(assetId) => choose({ assetId })}
				aria-labelledby={`${id}-title`}
				aria-describedby={
					selection.state === "selected" ? undefined : `${id}-state`
				}
				aria-busy={saving}
			>
				{versions.map((version) => {
					const radioId = `${id}-${version.assetId}`;
					return (
						<div key={version.assetId} className="flex min-w-0 gap-2">
							{/* aria-disabled while saving: disabled would drop the focus. */}
							<RadioGroupItem
								id={radioId}
								value={version.assetId}
								disabled={version.mediaId === null}
								aria-disabled={saving || undefined}
								aria-describedby={`${radioId}-details`}
								className="mt-0.5 shrink-0 aria-disabled:opacity-50"
								data-testid="studio-assets-version"
							/>
							<AssetVersionInfo
								version={version}
								radioId={radioId}
								detailsId={`${radioId}-details`}
							/>
						</div>
					);
				})}
			</RadioGroup>
			{failed && (
				<p role="alert" className="text-xs text-destructive">
					{t("studioAssets.saveFailed")}
				</p>
			)}
		</section>
	);
}
