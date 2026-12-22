export class IndependentFaceSelectionError extends Error {
	constructor({ count, cause }: { count: number; cause: unknown }) {
		const message =
			count === 0
				? "自研美颜未识别到清晰人脸，请选择人脸清晰可见的片段，或关闭面部效果。"
				: `自研美颜在当前画面识别到 ${count} 张脸，无法确定处理对象。请选择单人片段，或关闭面部效果并保留美体。`;
		super(message, { cause });
		this.name = "IndependentFaceSelectionError";
	}
}
