import { Link } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { useTranslation } from "@/lib/i18n";
import { Button } from "./ui/button";

export function AiStudioLink() {
	const { t } = useTranslation();
	if (!window.electronAPI?.aiStudio) return null;
	return (
		<Button asChild variant="outline" size="sm" className="text-sm">
			<Link to="/ai-studio" data-testid="ai-studio-link">
				<Sparkles className="text-amber-500" aria-hidden />
				{t("aiStudio.title")}
			</Link>
		</Button>
	);
}
