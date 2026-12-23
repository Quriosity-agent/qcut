export type PlateLayout = "snowfall" | "spring-water" | "frame";

export interface PlatePlacement {
	ratio: number;
	x: number;
	y: number;
	zoom: number;
	pivotX?: number;
	pivotY?: number;
}
const springWater: readonly PlatePlacement[] = [
	{
		ratio: 1,
		zoom: 0.86,
		x: 0.42291666666667,
		y: 0.42083333333333,
		pivotX: 0.5,
	},
	{
		ratio: 9 / 16,
		zoom: 0.63,
		x: 0.81296296296296,
		y: 0.30416666666667,
		pivotX: 0.91111111111111,
	},
	{
		ratio: 16 / 9,
		zoom: 0.54,
		x: 0.26666666666667,
		y: 0.46851851851852,
		pivotX: 0.5,
	},
	{ ratio: 3 / 4, zoom: 0.73, x: 0.48194444444444, y: 0.3625, pivotX: 0.5 },
	{ ratio: 4 / 3, zoom: 0.71, x: 0.334375, y: 0.45416666666667, pivotX: 0.5 },
];

export function plateTransform({
	layout,
	placements,
	width,
	height,
	scale,
	zoom,
}: {
	layout?: PlateLayout;
	placements?: readonly PlatePlacement[];
	width: number;
	height: number;
	scale: number;
	zoom: number;
}) {
	if (layout === "snowfall")
		return {
			shiftX: (-0.12638888888889 - 0.5) * width * scale,
			shiftY: 0,
			step: scale,
			edge: "repeat" as const,
		};
	if (layout === "frame" && !placements?.length)
		return {
			shiftX: 0,
			shiftY: 0,
			step: scale / Math.max(zoom, 1 / 65536),
			edge: "transparent" as const,
		};
	if (layout !== "spring-water" && !placements?.length)
		return { shiftX: 0, shiftY: 0, step: scale / zoom, edge: "clamp" as const };
	const ratio = width / height;
	const nearest = (placements?.length ? placements : springWater).reduce(
		(a, b) => (Math.abs(b.ratio - ratio) < Math.abs(a.ratio - ratio) ? b : a)
	);
	const step = scale / nearest.zoom;
	return {
		shiftX:
			width *
			((0.5 - nearest.x) * step + ((nearest.pivotX ?? 0.5) - 0.5) * scale),
		shiftY:
			height *
			((nearest.y - 0.5) * step + (0.5 - (nearest.pivotY ?? 0.5)) * scale),
		step,
		edge: "transparent" as const,
	};
}
