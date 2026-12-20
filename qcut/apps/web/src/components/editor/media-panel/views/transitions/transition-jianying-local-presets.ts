import { MEDIA_CATALOG } from "../../../../../../../../electron/native-pipeline/transitions/independent-catalog";
import { INDEPENDENT_TRANSITIONS } from "../../../../../../../../electron/native-pipeline/transitions/independent-presets";
import {
	JIANYING_TRANSITION_GROUPS,
	JIANYING_TRANSITIONS,
	type JianyingTransitionDefinition,
} from "../../../../../../../../electron/jianying-transition/jianying-transition-catalog";
import {
	defineTransitionPreset,
	type TransitionPreset,
} from "./transition-preset-types";

const LOCAL_GROUP_LABELS = new Map(
	JIANYING_TRANSITION_GROUPS.map((group) => [group.id, group.label])
);

export const JIANYING_LOCAL_TRANSITION_PRESETS: TransitionPreset[] =
	JIANYING_TRANSITIONS.filter(
		(transition) => transition.runtimeKind === "transition-segment"
	).map((transitionValue, index) => {
		const transition: JianyingTransitionDefinition = transitionValue;
		const independent = INDEPENDENT_TRANSITIONS.find(
			({ nativeId, packageHash }) =>
				nativeId === transition.id && packageHash === transition.metadataMd5
		);
		const optional = MEDIA_CATALOG.find(
			({ nativeId, packageHash }) =>
				nativeId === transition.id && packageHash === transition.metadataMd5
		);
		const groupLabel =
			LOCAL_GROUP_LABELS.get(transition.group) ?? transition.group;
		return defineTransitionPreset({
			id: transition.id,
			name: independent?.name ?? optional?.name ?? transition.name,
			localizedName: transition.localizedName,
			category: "lab",
			type: transition.preview.type,
			clipType: transition.preview.clipType,
			direction: transition.preview.direction,
			maskShape: transition.preview.maskShape,
			tuning: transition.preview.tuning,
			defaultDuration: transition.defaultDuration,
			backend: "jianying-local",
			jianyingGroup: transition.group,
			jianyingGroupLabel: groupLabel,
			packageHash: transition.metadataMd5,
			description: optional
				? `导入本地转场素材后，${transition.localizedName.trim()}由 QCut 自研 C++ 引擎渲染。未导入时使用本机剪映运行时。`
				: independent
					? `${transition.localizedName}由 QCut 自研 C++ 引擎渲染，无需安装剪映。`
					: `${transition.localizedName}由本机剪映运行时渲染，QCut 不内置或上传剪映效果文件。`,
			tags: [
				...(optional
					? [optional.id, "QCut C++", "本地转场素材"]
					: independent
						? [independent.id, "QCut C++"]
						: []),
				transition.resourceId,
				transition.metadataMd5,
				transition.family,
				groupLabel,
				transition.runtimeKind,
				transition.overlap ? "overlap" : "non-overlap",
			],
			premium: transition.access === "vip",
			popular: index < 6,
			latest: true,
		});
	});
