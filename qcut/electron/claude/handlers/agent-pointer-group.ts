import type { BrowserWindow } from "electron";
import {
	MAX_NAMED_POINTERS,
	type AgentPointerSwarmRequest,
	type AgentPointerVisualState,
} from "../../types/claude-pointer-api.js";
import { AgentPointerError } from "./agent-pointer-error.js";
import { assertPointerWindowAvailable } from "./agent-pointer-input.js";
import { assertInputDeadline } from "./agent-pointer-operation-queue.js";
import { buildPointerMovementPath } from "./agent-pointer-motion.js";
import type { AgentPointerTargetResolver } from "./agent-pointer-target-resolver.js";
import { AgentPointerVisualStateStore } from "./agent-pointer-visual-state.js";

type Pointer = AgentPointerVisualStateStore;

/** One group per window. Mutations run inside the window's input queue. */
export class AgentPointerGroup {
	private readonly win: BrowserWindow;
	private readonly named = new Map<string, Pointer>();
	private readonly primary: Pointer;
	recording: Pointer;

	constructor({ win }: { win: BrowserWindow }) {
		this.win = win;
		this.primary = new AgentPointerVisualStateStore({ win });
		this.recording = this.primary;
	}

	state({ pointerId }: { pointerId?: string }): AgentPointerVisualState {
		if (!pointerId) return this.primary.getState();
		const pointer = this.named.get(pointerId);
		return (
			pointer ?? new AgentPointerVisualStateStore({ win: this.win, pointerId })
		).getState();
	}

	private checkCapacity({ additional }: { additional: number }) {
		if (this.named.size + additional > MAX_NAMED_POINTERS) {
			throw new AgentPointerError({
				statusCode: 409,
				message:
					"Hide a named pointer before adding more than " +
					MAX_NAMED_POINTERS +
					" pointers.",
			});
		}
	}

	assertCapacity({ steps }: { steps: Array<{ pointerId?: string }> }) {
		const names = new Set<string>();
		for (const { pointerId } of steps)
			if (pointerId && !this.named.has(pointerId)) names.add(pointerId);
		this.checkCapacity({ additional: names.size });
	}

	select({ pointerId }: { pointerId?: string }): Pointer {
		if (!pointerId) return this.primary;
		const existing = this.named.get(pointerId);
		if (existing) return existing;
		this.checkCapacity({ additional: 1 });
		const colors = new Set(
			Array.from(
				this.named.values(),
				(pointer) => pointer.getState().colorIndex
			)
		);
		let colorIndex = 0;
		while (colors.has(colorIndex)) colorIndex++;
		const pointer = new AgentPointerVisualStateStore({
			win: this.win,
			pointerId,
			colorIndex,
		});
		this.named.set(pointerId, pointer);
		return pointer;
	}

	hide({ pointerId }: { pointerId?: string }) {
		const pointers = pointerId
			? [this.named.get(pointerId)]
			: [this.primary, ...this.named.values()];
		for (const pointer of pointers) {
			if (!pointer) continue;
			if (this.recording === pointer) this.recording = this.primary;
			if (!pointer.getState().visible) continue;
			pointer.update({
				visible: false,
				active: false,
				action: "hidden",
				pressed: false,
				dragging: false,
				button: null,
				inputMode: null,
				pulseId: 0,
			});
		}
		if (pointerId) this.named.delete(pointerId);
		else this.named.clear();
	}

	async swarm({
		request,
		targets,
		sleep,
	}: {
		request: AgentPointerSwarmRequest;
		targets: AgentPointerTargetResolver;
		sleep: (input: { durationMs: number }) => Promise<void>;
	}): Promise<AgentPointerVisualState[]> {
		assertPointerWindowAvailable({ win: this.win });
		const { pointers, durationMs = 550 } = request;
		this.assertCapacity({ steps: pointers });
		// Resolve the whole formation before changing any cursor.
		const destinations = await Promise.all(
			pointers.map((target) => targets.resolve({ target }))
		);
		assertPointerWindowAvailable({ win: this.win });
		assertInputDeadline(request);
		const steps = Math.max(1, Math.ceil(durationMs / 20));
		const paths = pointers.map(({ pointerId }, index) => {
			const pointer = this.select({ pointerId });
			const from = targets.currentOrCenter({
				currentPosition: pointer.position,
			});
			const points = buildPointerMovementPath({
				from,
				to: destinations[index],
				steps,
			});
			return { pointer, from, points };
		});
		const frame = async (index: number): Promise<void> => {
			assertPointerWindowAvailable({ win: this.win });
			for (const { pointer, from, points } of paths) {
				const position =
					index === 0 ? from : points[Math.min(index, points.length) - 1];
				pointer.position = position;
				pointer.update({
					...position,
					action: "move",
					inputMode: null,
					pressed: false,
					dragging: false,
					button: null,
				});
			}
			if (index === steps) return;
			await sleep({ durationMs: durationMs / steps });
			return frame(index + 1);
		};
		await frame(durationMs === 0 ? steps : 0);
		return paths.map(({ pointer }) => {
			pointer.scheduleIdle();
			return pointer.getState();
		});
	}
}
