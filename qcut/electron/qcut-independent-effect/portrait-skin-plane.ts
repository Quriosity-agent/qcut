import { startSkinWorker } from "../qcut-independent-filter/independent-skin-mask.js";
import { cameraSkinLayout, cameraSkinOptions } from "./camera-skin.js";
import { maskStream } from "./portrait-mask-stream.js";

type SkinWorker = Pick<
	ReturnType<typeof startSkinWorker>,
	"render" | "dispose"
>;

export function createSkinPlane({
	width,
	height,
	start = () =>
		startSkinWorker({ ...cameraSkinOptions(), effectProtocol: true }),
}: {
	width: number;
	height: number;
	start?: () => SkinWorker;
}) {
	const { mask } = cameraSkinLayout({ width, height });
	const stream = maskStream({ ...mask, orientation: "bottom-left" });
	let worker: SkinWorker | undefined;
	let closing: Promise<void> | undefined;
	return {
		texture: stream.texture,
		async prepare({ input }: { input: Uint8Array }) {
			if (closing) throw new Error("Skin plane closed.");
			worker ??= start();
			const matte = await worker.render({ width, height, rgba: input });
			stream.update({ mask: matte });
			return stream.data;
		},
		close() {
			closing ??= worker?.dispose() ?? Promise.resolve();
			return closing;
		},
	};
}
