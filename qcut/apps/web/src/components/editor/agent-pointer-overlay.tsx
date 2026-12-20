import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bot, MousePointer2 } from "lucide-react";
import {
	platform,
	type PlatformAgentPointerVisualState,
} from "@qcut/platform-core";

interface TrailPoint {
	x: number;
	y: number;
}

interface Cursor {
	pointer: PlatformAgentPointerVisualState;
	trail: TrailPoint[];
}

const MAX_TRAIL_POINTS = 28;
const TRAIL_CLEAR_DELAY_MS = 650;
const COLORS = [
	"#5eead4",
	"#fda4af",
	"#fcd34d",
	"#a5b4fc",
	"#bef264",
	"#93c5fd",
	"#f0abfc",
	"#fdba74",
	"#67e8f9",
	"#c4b5fd",
	"#86efac",
	"#f9a8d4",
];

function appendTrailPoint({
	trail,
	point,
}: {
	trail: TrailPoint[];
	point: TrailPoint;
}) {
	const last = trail.at(-1);
	if (last?.x === point.x && last.y === point.y) return trail;
	return [...trail.slice(-(MAX_TRAIL_POINTS - 1)), { x: point.x, y: point.y }];
}

function PointerCursor({ pointer, trail }: Cursor) {
	const color = pointer.pointerId ? COLORS[pointer.colorIndex ?? 0] : "#22d3ee";
	const nearRight = pointer.x > window.innerWidth - 155;
	const nearBottom = pointer.y > window.innerHeight - 54;
	return (
		<>
			{trail.length > 1 && (
				<svg aria-hidden="true" className="absolute inset-0 h-full w-full">
					<polyline
						fill="none"
						points={trail.map(({ x, y }) => x + "," + y).join(" ")}
						stroke={color}
						strokeOpacity={0.72}
						strokeLinecap="round"
						strokeLinejoin="round"
						strokeWidth="3"
					/>
				</svg>
			)}
			<motion.div
				animate={{
					x: pointer.x - 2,
					y: pointer.y - 2,
					scale: pointer.pressed ? 0.9 : 1,
				}}
				className="absolute left-0 top-0 h-8 w-8"
				data-testid="agent-pointer-cursor"
				data-pointer-id={pointer.pointerId}
				initial={false}
				transition={{ duration: 0.055, ease: "linear" }}
			>
				<MousePointer2
					aria-hidden="true"
					className="h-7 w-7 text-slate-950 drop-shadow-[0_1px_2px_rgba(255,255,255,0.75)]"
					fill={color}
					strokeWidth={1.8}
				/>
				{pointer.pointerId && (
					<span
						className="absolute max-w-32 truncate rounded-md px-2 py-0.5 text-xs font-semibold text-slate-950 shadow-md"
						style={{
							backgroundColor: color,
							top: nearBottom ? -20 : 22,
							...(nearRight ? { right: 30 } : { left: 19 }),
						}}
					>
						{pointer.pointerId}
					</span>
				)}
				<AnimatePresence>
					{pointer.pulseId > 0 && !pointer.pressed && (
						<motion.span
							animate={{ opacity: 0, scale: 2.4 }}
							className="absolute left-0 top-0 h-4 w-4 rounded-full border-2"
							style={{ borderColor: pointer.pointerId ? color : "#fcd34d" }}
							exit={{ opacity: 0 }}
							initial={{ opacity: 0.9, scale: 0.35 }}
							key={pointer.pulseId}
							transition={{ duration: 0.45, ease: "easeOut" }}
						/>
					)}
				</AnimatePresence>
			</motion.div>
		</>
	);
}

export function AgentPointerOverlay() {
	const [cursors, setCursors] = useState(new Map<string, Cursor>());
	useEffect(() => {
		const bridge = platform().claude?.pointer;
		if (!bridge) return;
		const timers = new Map<string, ReturnType<typeof setTimeout>>();
		const dragging = new Set<string>();
		bridge.onStateChange((pointer) => {
			const id = pointer.pointerId ?? "";
			if (!pointer.visible || pointer.dragging) {
				clearTimeout(timers.get(id));
				timers.delete(id);
				if (pointer.visible) dragging.add(id);
				else dragging.delete(id);
			} else if (dragging.delete(id)) {
				timers.set(
					id,
					setTimeout(() => {
						timers.delete(id);
						setCursors((current) => {
							const cursor = current.get(id);
							if (!cursor) return current;
							return new Map(current).set(id, {
								pointer: cursor.pointer,
								trail: [],
							});
						});
					}, TRAIL_CLEAR_DELAY_MS)
				);
			}
			setCursors((current) => {
				const next = new Map(current);
				const trail = current.get(id)?.trail ?? [];
				next.delete(id);
				if (pointer.visible)
					next.set(id, {
						pointer,
						trail: pointer.dragging
							? appendTrailPoint({ trail, point: pointer })
							: trail,
					});
				return next;
			});
		});
		return () => {
			bridge.removeListeners();
			for (const timer of timers.values()) clearTimeout(timer);
		};
	}, []);
	if (!cursors.size) return null;
	const status = [...cursors.values()]
		.reverse()
		.find(({ pointer }) => pointer.active && pointer.inputMode)?.pointer;
	return (
		<div
			data-qcut-snapshot-ignore="true"
			data-testid="agent-pointer-overlay"
			className="pointer-events-none fixed inset-0 z-[10000] overflow-hidden"
		>
			{Array.from(cursors, ([id, cursor]) => (
				<PointerCursor key={id} {...cursor} />
			))}
			<AnimatePresence>
				{status && (
					<motion.div
						animate={{ opacity: 1, y: 0 }}
						className="absolute left-1/2 top-14 flex -translate-x-1/2 items-center gap-2 rounded-md border border-cyan-300/35 bg-neutral-950/90 px-3 py-2 text-xs text-white shadow-lg backdrop-blur-sm"
						exit={{ opacity: 0, y: -4 }}
						initial={{ opacity: 0, y: -4 }}
						role="status"
						transition={{ duration: 0.14 }}
					>
						<Bot aria-hidden="true" className="h-4 w-4 text-cyan-300" />
						<span className="font-medium">
							{status.pointerId ??
								(status.inputMode === "background"
									? "Agent 后台操作"
									: "Agent 正在操作")}
						</span>
						<span className="text-neutral-400">{status.label}</span>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
