import { FlaskConical } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { JianyingEffectDefinition } from "@/types/electron";

const width = 160;
const height = 90;
const thumbnails = new Map<string, string>();
let source: Promise<HTMLImageElement> | undefined;
let queue = Promise.resolve();

function loadSource() {
	if (source) return source;
	const image = new Image();
	image.src = new URL(
		`${import.meta.env.BASE_URL}images/filter-previews/none.webp`,
		document.baseURI
	).href;
	source = image
		.decode()
		.then(() => image)
		.catch((cause) => {
			source = undefined;
			throw cause;
		});
	return source;
}

async function drawCover({
	definition,
}: {
	definition: JianyingEffectDefinition;
}) {
	const api = window.electronAPI?.jianyingEffects;
	if (!api?.independentFrame) return;
	const image = await loadSource();
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d");
	if (!context) return;
	context.drawImage(image, 0, 0, width, height);
	const pixels = context.getImageData(0, 0, width, height);
	const durationSeconds = definition.defaultDurationMs / 1000;
	const frameRate = 24;
	const rgba = await api.independentFrame({
		still: true,
		frameRate,
		width,
		height,
		rgba: new Uint8Array(pixels.data.buffer),
		effects: [
			{
				effectId: definition.id,
				packageHash: definition.packageHash,
				frame: Math.floor(durationSeconds * frameRate * 0.4),
				durationSeconds,
				adjustValues: [],
			},
		],
	});
	if (rgba.byteLength !== pixels.data.byteLength) return;
	pixels.data.set(rgba);
	context.putImageData(pixels, 0, 0);
	return canvas.toDataURL("image/webp", 0.87);
}

export function IndependentEffectCover({
	definition,
}: {
	definition: JianyingEffectDefinition;
}) {
	const target = useRef<HTMLDivElement>(null);
	const key = `${definition.id}:${definition.packageHash}`;
	const [result, setResult] = useState(() => thumbnails.get(key));
	useEffect(() => {
		const node = target.current;
		if (
			!node ||
			!definition.supported ||
			!definition.installed ||
			typeof IntersectionObserver === "undefined"
		)
			return;
		let visible = false;
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (!visible) return;
			// Leave the frame queue available to the timeline while browsing a large category.
			queue = queue
				.then(async () => {
					if (!visible) return;
					const url = thumbnails.get(key) ?? (await drawCover({ definition }));
					if (!url) return;
					if (thumbnails.size >= 128) thumbnails.clear();
					thumbnails.set(key, url);
					if (visible) setResult(url);
				})
				.catch(() => {
					/* Keep the icon if the optional thumbnail is unavailable. */
				});
		});
		observer.observe(node);
		return () => {
			visible = false;
			observer.disconnect();
		};
	}, [key, definition]);
	return (
		<div
			ref={target}
			className="flex h-full w-full items-center justify-center text-muted-foreground"
		>
			{result ? (
				<img
					alt=""
					draggable={false}
					src={result}
					className="h-full w-full object-cover"
				/>
			) : (
				<FlaskConical aria-hidden="true" className="size-4" />
			)}
		</div>
	);
}
