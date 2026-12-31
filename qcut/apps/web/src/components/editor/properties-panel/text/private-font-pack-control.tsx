import { useState } from "react";
import { Check, Download, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
	JianyingFontLabAPI,
	JianyingFontLabListResult,
} from "@/types/electron";

const messages = {
	access:
		"请确认网络连接，运行 gh auth login 登录有权读取 qcut-fonts 的 GitHub 账号，然后重试。",
	offline: "离线模式下无法补齐字体。请关闭 QCUT_FONT_OFFLINE 后重试。",
	storage: "无法读写字体缓存。请检查磁盘空间和目录权限。",
	verification: "字体包未通过校验。请检查下载和本机缓存后重试。",
};

export function PrivateFontPackControl({
	pack,
	install,
	disabled,
	onInstalled,
}: {
	pack: NonNullable<JianyingFontLabListResult["privatePack"]>;
	install: NonNullable<JianyingFontLabAPI["installPrivatePack"]>;
	disabled: boolean;
	onInstalled: () => Promise<boolean>;
}) {
	const [busy, setBusy] = useState(false);
	const [issue, setIssue] = useState("");
	const [verified, setVerified] = useState(false);
	const action = pack.cached ? "校验私有字体" : "安装私有字体";
	const request = async () => {
		if (busy || disabled) return;
		setBusy(true);
		setIssue("");
		setVerified(false);
		try {
			const result = await install();
			if (!result.ok) {
				setIssue(messages[result.reason]);
				return;
			}
			if (await onInstalled()) setVerified(true);
			else setIssue("已写入字体，请重新扫描以确认本机字体列表。");
		} catch {
			setIssue("安装未完成，请稍后重试。");
		} finally {
			setBusy(false);
		}
	};
	const description = pack.cached
		? `${verified ? "校验通过" : "已安装"} · ${pack.count} 份字体可离线使用`
		: `${pack.count} 份字体 · ${Math.ceil(pack.bytes / 1_000_000)} MB · 需 GitHub 读取权限`;
	const detail = issue && pack.cached ? "字体缓存校验未通过" : description;
	return (
		<div className="space-y-1.5 rounded-md bg-white/[0.04] px-2.5 py-1.5">
			<div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
				<span role="status" className="text-[11px] text-muted-foreground">
					{busy ? "正在检查本机缓存并补齐缺失的字体…" : detail}
				</span>
				<Button
					type="button"
					size="sm"
					variant={pack.cached ? "text" : "outline"}
					className="h-6 shrink-0 gap-1.5 px-2 text-[11px]"
					disabled={disabled || busy}
					onClick={() => void request()}
					onKeyDown={(event) => {
						if (event.key === "Escape") event.currentTarget.blur();
					}}
				>
					{busy ? (
						<Loader2 className="size-3 animate-spin" aria-hidden="true" />
					) : issue ? (
						<RefreshCw className="size-3" aria-hidden="true" />
					) : pack.cached ? (
						<Check className="size-3 text-emerald-400" aria-hidden="true" />
					) : (
						<Download className="size-3" aria-hidden="true" />
					)}
					{busy ? "处理中…" : action}
				</Button>
			</div>
			{issue ? (
				<p
					role="alert"
					className="break-words text-[11px] leading-4 text-amber-300"
				>
					{issue}
				</p>
			) : null}
		</div>
	);
}
