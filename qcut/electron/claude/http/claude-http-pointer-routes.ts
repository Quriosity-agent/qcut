import {
	type PointerBatchRequest,
	parsePointerBatch,
	validPointerId,
} from "../../types/claude-pointer-batch.js";
import type {
	AgentKeyboardModifier,
	AgentKeyboardPressRequest,
	AgentKeyboardResult,
	AgentKeyboardTypeRequest,
	AgentPointerButton,
	AgentPointerClickRequest,
	AgentPointerDragMode,
	AgentPointerDragRequest,
	AgentPointerDropFilesRequest,
	AgentPointerHitTestRequest,
	AgentPointerHitTestResult,
	AgentPointerMoveRequest,
	AgentPointerRulerLabelsResult,
	AgentPointerResult,
	AgentPointerScrollRequest,
	AgentPointerSwarmRequest,
	AgentPointerScope,
	AgentPointerTarget,
	AgentPointerVisualState,
	EditorWindowFocusResult,
	EditorWindowsResult,
} from "../../types/claude-api.js";
import {
	clickFitsDeadline,
	keyPressTimingError,
	MAX_CLICK_HOLD_MS,
	MAX_NAMED_POINTERS,
	MAX_SWARM_DURATION_MS,
	POINTER_REQUEST_TIMEOUT_MS,
	DEFAULT_AGENT_POINTER_INPUT_MODE,
} from "../../types/claude-api.js";
import { AgentPointerError } from "../handlers/agent-pointer-error.js";
import { EditorSnapshotActionError } from "../handlers/claude-snapshot-handler.js";
import type { Router } from "../utils/http-router.js";
import { HttpError } from "../utils/http-router.js";

interface WindowScopedRequest {
	windowId?: number;
}

interface AgentPointerRouteHandlers {
	batch: (request: PointerBatchRequest) => Promise<unknown>;
	swarm: (
		request: AgentPointerSwarmRequest
	) => Promise<AgentPointerVisualState[]>;
	getState: (request: AgentPointerScope) => Promise<AgentPointerVisualState>;
	listWindows: () => Promise<EditorWindowsResult>;
	/** Optional so handler sets predating it keep compiling; the route 501s. */
	focusWindow?: (
		request: WindowScopedRequest
	) => Promise<EditorWindowFocusResult>;
	move: (request: AgentPointerMoveRequest) => Promise<AgentPointerResult>;
	hover: (request: AgentPointerMoveRequest) => Promise<AgentPointerResult>;
	click: (request: AgentPointerClickRequest) => Promise<AgentPointerResult>;
	doubleClick: (
		request: AgentPointerClickRequest
	) => Promise<AgentPointerResult>;
	rightClick: (
		request: AgentPointerClickRequest
	) => Promise<AgentPointerResult>;
	drag: (request: AgentPointerDragRequest) => Promise<AgentPointerResult>;
	scroll: (request: AgentPointerScrollRequest) => Promise<AgentPointerResult>;
	hide: (request: AgentPointerScope) => Promise<AgentPointerResult>;
	hitTest: (
		request: AgentPointerHitTestRequest
	) => Promise<AgentPointerHitTestResult>;
	dropFiles: (
		request: AgentPointerDropFilesRequest
	) => Promise<AgentPointerResult>;
	rulerLabels: (
		request: WindowScopedRequest
	) => Promise<AgentPointerRulerLabelsResult>;
	pressKeys: (
		request: AgentKeyboardPressRequest
	) => Promise<AgentKeyboardResult>;
	typeText: (request: AgentKeyboardTypeRequest) => Promise<AgentKeyboardResult>;
	timeoutMs?: number;
}

function requireBodyObject({
	body,
}: {
	body: unknown;
}): Record<string, unknown> {
	if (typeof body !== "object" || body === null || Array.isArray(body)) {
		throw new HttpError(400, "Pointer request body must be an object.");
	}
	return body as Record<string, unknown>;
}

function parseFiniteNumber({
	value,
	field,
}: {
	value: unknown;
	field: string;
}): number | undefined {
	if (value === undefined) return undefined;
	if (typeof value !== "number" || !Number.isFinite(value)) {
		throw new HttpError(400, `Pointer '${field}' must be a finite number.`);
	}
	return value;
}

export function parseAgentPointerTarget({
	value,
	required = true,
	field = "target",
}: {
	value: unknown;
	required?: boolean;
	field?: string;
}): AgentPointerTarget {
	const body = requireBodyObject({ body: value });
	const rawRef = body.ref;
	const ref =
		typeof rawRef === "string" && rawRef.trim().length > 0
			? rawRef.trim()
			: undefined;
	if (rawRef !== undefined && !ref) {
		throw new HttpError(400, `Pointer '${field}.ref' must be non-empty.`);
	}

	const x = parseFiniteNumber({ value: body.x, field: `${field}.x` });
	const y = parseFiniteNumber({ value: body.y, field: `${field}.y` });
	const hasCoordinates = x !== undefined || y !== undefined;
	if (hasCoordinates && (x === undefined || y === undefined)) {
		throw new HttpError(
			400,
			`Pointer '${field}' requires both x and y coordinates.`
		);
	}
	if (ref && hasCoordinates) {
		throw new HttpError(
			400,
			`Pointer '${field}' accepts either ref or coordinates, not both.`
		);
	}
	if (!ref && !hasCoordinates && required) {
		throw new HttpError(
			400,
			`Pointer '${field}' requires either ref or x/y coordinates.`
		);
	}

	if (ref) return { ref };
	if (x !== undefined && y !== undefined) return { x, y };
	return {};
}

export function parseAgentPointerInputMode({
	value,
}: {
	value: unknown;
}): "background" | "foreground" {
	if (value === undefined) return DEFAULT_AGENT_POINTER_INPUT_MODE;
	if (value === "background" || value === "foreground") return value;
	throw new HttpError(
		400,
		"Pointer 'inputMode' must be 'background' or 'foreground'."
	);
}

const AGENT_POINTER_DRAG_MODES: readonly AgentPointerDragMode[] = [
	"auto",
	"html5",
	"mouse",
];

export function parseAgentPointerDragMode({
	value,
}: {
	value: unknown;
}): AgentPointerDragMode | undefined {
	if (value === undefined) return undefined;
	if (
		typeof value === "string" &&
		(AGENT_POINTER_DRAG_MODES as readonly string[]).includes(value)
	) {
		return value as AgentPointerDragMode;
	}
	throw new HttpError(
		400,
		"Pointer 'dnd' must be 'auto', 'html5', or 'mouse'."
	);
}

const MODIFIER_ALIASES: Record<string, AgentKeyboardModifier> = {
	alt: "Alt",
	option: "Alt",
	ctrl: "Control",
	control: "Control",
	cmd: "Meta",
	command: "Meta",
	meta: "Meta",
	super: "Meta",
	shift: "Shift",
};

export function parseAgentPointerModifiers({
	value,
}: {
	value: unknown;
}): AgentKeyboardModifier[] | undefined {
	if (value === undefined) return undefined;
	const list = Array.isArray(value)
		? value
		: typeof value === "string"
			? value.split(",")
			: null;
	if (!list) {
		throw new HttpError(
			400,
			'Pointer \'modifiers\' must be an array such as ["Shift", "Meta"].'
		);
	}
	const modifiers: AgentKeyboardModifier[] = [];
	for (const entry of list) {
		if (typeof entry !== "string") {
			throw new HttpError(400, "Pointer modifiers must be strings.");
		}
		const trimmed = entry.trim();
		if (!trimmed) continue;
		const modifier = MODIFIER_ALIASES[trimmed.toLowerCase()];
		if (!modifier) {
			throw new HttpError(
				400,
				`Unsupported pointer modifier '${trimmed}'. Use alt, ctrl, cmd/meta, or shift.`
			);
		}
		if (!modifiers.includes(modifier)) modifiers.push(modifier);
	}
	return modifiers;
}

export function parseAgentPointerButton({
	value,
}: {
	value: unknown;
}): AgentPointerButton | undefined {
	if (value === undefined) return undefined;
	if (value === "left" || value === "middle" || value === "right") return value;
	throw new HttpError(
		400,
		"Pointer 'button' must be 'left', 'middle', or 'right'."
	);
}

export function parseAgentPointerClickCount({
	value,
}: {
	value: unknown;
}): number | undefined {
	if (value === undefined) return undefined;
	if (
		typeof value === "number" &&
		Number.isInteger(value) &&
		value >= 1 &&
		value <= 3
	) {
		return value;
	}
	throw new HttpError(
		400,
		"Pointer 'clickCount' must be an integer from 1 to 3."
	);
}

export function parseAgentPointerWindowId({
	value,
}: {
	value: unknown;
}): number | undefined {
	if (value === undefined || value === "" || value === null) return undefined;
	const parsed = typeof value === "string" ? Number(value) : value;
	if (typeof parsed === "number" && Number.isInteger(parsed) && parsed > 0) {
		return parsed;
	}
	throw new HttpError(400, "Pointer 'windowId' must be a positive integer.");
}

export function parsePointerId({
	value,
}: {
	value: unknown;
}): string | undefined {
	if (value === undefined) return undefined;
	if (typeof value !== "string" || !validPointerId({ value })) {
		throw new HttpError(
			400,
			"pointerId must be 1–24 letters, digits, underscores or hyphens."
		);
	}
	return value;
}

export function parseSwarmRequest({
	body,
}: {
	body: unknown;
}): AgentPointerSwarmRequest {
	const parsed = requireBodyObject({ body });
	if (
		!Array.isArray(parsed.pointers) ||
		parsed.pointers.length === 0 ||
		parsed.pointers.length > MAX_NAMED_POINTERS
	) {
		throw new HttpError(
			400,
			"Provide 1 to " + MAX_NAMED_POINTERS + " pointers."
		);
	}
	const durationMs = parseFiniteNumber({
		value: parsed.durationMs,
		field: "durationMs",
	});
	if (
		durationMs !== undefined &&
		(durationMs < 0 || durationMs > MAX_SWARM_DURATION_MS)
	) {
		throw new HttpError(
			400,
			"Swarm durationMs must be between 0 and " + MAX_SWARM_DURATION_MS + "."
		);
	}
	const ids = new Set<string>();
	const pointers = parsed.pointers.map((item: unknown) => {
		const target = requireBodyObject({ body: item });
		const pointerId = parsePointerId({ value: target.pointerId });
		if (!pointerId || ids.has(pointerId))
			throw new HttpError(400, "Each swarm target needs a unique pointerId.");
		ids.add(pointerId);
		return { pointerId, ...parseAgentPointerTarget({ value: target }) };
	});
	return {
		pointers,
		durationMs,
		windowId: parseAgentPointerWindowId({ value: parsed.windowId }),
	};
}

function parseHitTestRequest({
	body,
}: {
	body: unknown;
}): AgentPointerHitTestRequest {
	const parsed = requireBodyObject({ body });
	const x = parseFiniteNumber({ value: parsed.x, field: "x" });
	const y = parseFiniteNumber({ value: parsed.y, field: "y" });
	if (x === undefined || y === undefined) {
		throw new HttpError(400, "Pointer hit-test requires x and y coordinates.");
	}
	return {
		x,
		y,
		windowId: parseAgentPointerWindowId({ value: parsed.windowId }),
	};
}

export type AgentPointerTargetRoute =
	| "move"
	| "hover"
	| "click"
	| "double-click"
	| "right-click";

function isProvided(value: unknown): boolean {
	return value !== undefined && value !== null;
}

export function parseTargetRequest({
	body,
	action = "click",
}: {
	body: unknown;
	action?: AgentPointerTargetRoute;
}): AgentPointerClickRequest {
	const parsed = requireBodyObject({ body });
	const durationMs = parseFiniteNumber({
		value: parsed.durationMs,
		field: "durationMs",
	});
	if (durationMs !== undefined && durationMs < 0) {
		throw new HttpError(400, "Pointer 'durationMs' must be >= 0.");
	}
	const holdMs = parseFiniteNumber({ value: parsed.holdMs, field: "holdMs" });
	if (holdMs !== undefined && (holdMs < 0 || holdMs > MAX_CLICK_HOLD_MS)) {
		throw new HttpError(
			400,
			"Pointer 'holdMs' must be between 0 and " + MAX_CLICK_HOLD_MS + "."
		);
	}
	// Only the click route honors these; double-click and right-click fix the
	// button and count themselves, and move/hover never press anything.
	if (
		action !== "click" &&
		(isProvided(parsed.button) ||
			isProvided(parsed.clickCount) ||
			holdMs !== undefined)
	) {
		throw new HttpError(
			400,
			`Pointer 'button', 'clickCount' and 'holdMs' apply to the click route only; '${action}' would ignore them.`
		);
	}
	const clickCount = parseAgentPointerClickCount({ value: parsed.clickCount });
	if (
		action === "click" &&
		!clickFitsDeadline({ durationMs, holdMs, clickCount })
	) {
		throw new HttpError(
			400,
			"Click movement, holds and gaps must fit within the pointer request timeout."
		);
	}
	return {
		...parseAgentPointerTarget({ value: parsed }),
		inputMode: parseAgentPointerInputMode({ value: parsed.inputMode }),
		durationMs,
		modifiers: parseAgentPointerModifiers({ value: parsed.modifiers }),
		button: parseAgentPointerButton({ value: parsed.button }),
		clickCount,
		...(holdMs !== undefined ? { holdMs } : {}),
		pointerId: parsePointerId({ value: parsed.pointerId }),
		windowId: parseAgentPointerWindowId({ value: parsed.windowId }),
	};
}

function parseDragRequest({
	body,
}: {
	body: unknown;
}): AgentPointerDragRequest {
	const parsed = requireBodyObject({ body });
	const holdMs = parseFiniteNumber({ value: parsed.holdMs, field: "holdMs" });
	const durationMs = parseFiniteNumber({
		value: parsed.durationMs,
		field: "durationMs",
	});
	const releaseDelayMs = parseFiniteNumber({
		value: parsed.releaseDelayMs,
		field: "releaseDelayMs",
	});
	const steps = parseFiniteNumber({ value: parsed.steps, field: "steps" });
	const dragStartTimeoutMs = parseFiniteNumber({
		value: parsed.dragStartTimeoutMs,
		field: "dragStartTimeoutMs",
	});
	for (const [field, value] of [
		["holdMs", holdMs],
		["durationMs", durationMs],
		["releaseDelayMs", releaseDelayMs],
		["dragStartTimeoutMs", dragStartTimeoutMs],
	] as const) {
		if (value !== undefined && value < 0) {
			throw new HttpError(400, `Pointer '${field}' must be >= 0.`);
		}
	}
	if (
		steps !== undefined &&
		(!Number.isInteger(steps) || steps < 1 || steps > 500)
	) {
		throw new HttpError(
			400,
			"Pointer 'steps' must be an integer from 1 to 500."
		);
	}
	let via: AgentPointerTarget[] | undefined;
	if (parsed.via !== undefined) {
		if (!Array.isArray(parsed.via) || parsed.via.length > 50) {
			throw new HttpError(
				400,
				"Pointer 'via' must be an array of up to 50 targets."
			);
		}
		via = parsed.via.map((target, index) =>
			parseAgentPointerTarget({ value: target, field: `via[${index}]` })
		);
	}
	return {
		from: parseAgentPointerTarget({ value: parsed.from, field: "from" }),
		to: parseAgentPointerTarget({ value: parsed.to, field: "to" }),
		inputMode: parseAgentPointerInputMode({ value: parsed.inputMode }),
		via,
		holdMs,
		durationMs,
		releaseDelayMs,
		steps,
		dnd: parseAgentPointerDragMode({ value: parsed.dnd }),
		dragStartTimeoutMs,
		modifiers: parseAgentPointerModifiers({ value: parsed.modifiers }),
		button: parseAgentPointerButton({ value: parsed.button }),
		pointerId: parsePointerId({ value: parsed.pointerId }),
		windowId: parseAgentPointerWindowId({ value: parsed.windowId }),
	};
}

export function parseKeyboardPressRequest(
	body: unknown
): AgentKeyboardPressRequest {
	const parsed = requireBodyObject({ body });
	if (!Array.isArray(parsed.keys) || parsed.keys.length === 0) {
		throw new HttpError(
			400,
			"Keyboard press requires a non-empty 'keys' array."
		);
	}
	const keys = parsed.keys.map((key) => {
		if (typeof key !== "string" || !key.trim()) {
			throw new HttpError(
				400,
				"Every keyboard key must be a non-empty string."
			);
		}
		return key.trim();
	});
	const intervalMs = parseFiniteNumber({
		value: parsed.intervalMs,
		field: "intervalMs",
	});
	if (intervalMs !== undefined && intervalMs < 0) {
		throw new HttpError(400, "Keyboard 'intervalMs' must be >= 0.");
	}
	const holdMs = parseFiniteNumber({ value: parsed.holdMs, field: "holdMs" });
	if (holdMs !== undefined) {
		const error = keyPressTimingError({
			holdMs,
			intervalMs,
			keyCount: keys.length,
		});
		if (error) throw new HttpError(400, error);
	}
	return {
		keys,
		intervalMs,
		...(holdMs !== undefined ? { holdMs } : {}),
		inputMode: parseAgentPointerInputMode({ value: parsed.inputMode }),
		windowId: parseAgentPointerWindowId({ value: parsed.windowId }),
	};
}

function parseKeyboardTypeRequest(body: unknown): AgentKeyboardTypeRequest {
	const parsed = requireBodyObject({ body });
	if (typeof parsed.text !== "string") {
		throw new HttpError(400, "Keyboard type requires string 'text'.");
	}
	const intervalMs = parseFiniteNumber({
		value: parsed.intervalMs,
		field: "intervalMs",
	});
	if (intervalMs !== undefined && intervalMs < 0) {
		throw new HttpError(400, "Keyboard 'intervalMs' must be >= 0.");
	}
	if (parsed.keyEvents !== undefined && typeof parsed.keyEvents !== "boolean") {
		throw new HttpError(400, "Keyboard 'keyEvents' must be a boolean.");
	}
	return {
		text: parsed.text,
		intervalMs,
		inputMode: parseAgentPointerInputMode({ value: parsed.inputMode }),
		...(parsed.keyEvents === true ? { keyEvents: true } : {}),
		windowId: parseAgentPointerWindowId({ value: parsed.windowId }),
	};
}

const MAX_DROP_FILES = 50;

function parseDropFilesRequest({
	body,
}: {
	body: unknown;
}): AgentPointerDropFilesRequest {
	const parsed = requireBodyObject({ body });
	if (
		!Array.isArray(parsed.files) ||
		parsed.files.length === 0 ||
		parsed.files.length > MAX_DROP_FILES
	) {
		throw new HttpError(
			400,
			`Pointer drop-files requires 1 to ${MAX_DROP_FILES} file paths in 'files'.`
		);
	}
	const files = parsed.files.map((file) => {
		if (typeof file !== "string" || !file.trim()) {
			throw new HttpError(400, "Every dropped file must be a non-empty path.");
		}
		return file;
	});
	const durationMs = parseFiniteNumber({
		value: parsed.durationMs,
		field: "durationMs",
	});
	if (durationMs !== undefined && durationMs < 0) {
		throw new HttpError(400, "Pointer 'durationMs' must be >= 0.");
	}
	return {
		...parseAgentPointerTarget({ value: parsed }),
		files,
		inputMode: parseAgentPointerInputMode({ value: parsed.inputMode }),
		modifiers: parseAgentPointerModifiers({ value: parsed.modifiers }),
		durationMs,
		pointerId: parsePointerId({ value: parsed.pointerId }),
		windowId: parseAgentPointerWindowId({ value: parsed.windowId }),
	};
}

function parseScrollRequest({
	body,
}: {
	body: unknown;
}): AgentPointerScrollRequest {
	const parsed = requireBodyObject({ body });
	const target = parseAgentPointerTarget({ value: parsed, required: false });
	const deltaX = parseFiniteNumber({ value: parsed.deltaX, field: "deltaX" });
	const deltaY = parseFiniteNumber({ value: parsed.deltaY, field: "deltaY" });
	if (deltaX === undefined && deltaY === undefined) {
		throw new HttpError(400, "Pointer scroll requires deltaX or deltaY.");
	}
	return {
		...target,
		inputMode: parseAgentPointerInputMode({ value: parsed.inputMode }),
		deltaX,
		deltaY,
		modifiers: parseAgentPointerModifiers({ value: parsed.modifiers }),
		pointerId: parsePointerId({ value: parsed.pointerId }),
		windowId: parseAgentPointerWindowId({ value: parsed.windowId }),
	};
}

async function withPointerTimeout<T>({
	timeoutMs,
	work,
}: {
	timeoutMs: number;
	work: (deadline: number) => Promise<T>;
}): Promise<T> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		return await Promise.race([
			work(Date.now() + timeoutMs),
			new Promise<never>((_, reject) => {
				timer = setTimeout(
					() => reject(new HttpError(504, "Pointer action timed out")),
					timeoutMs
				);
			}),
		]);
	} catch (error) {
		if (error instanceof HttpError) throw error;
		if (
			error instanceof AgentPointerError ||
			error instanceof EditorSnapshotActionError
		) {
			throw new HttpError(error.statusCode, error.message);
		}
		throw error;
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}

export function registerAgentPointerRoutes(
	router: Router,
	handlers: AgentPointerRouteHandlers
): void {
	const timeoutMs = handlers.timeoutMs ?? POINTER_REQUEST_TIMEOUT_MS;

	router.post("/api/claude/pointer/batch", async (req) => {
		const body = requireBodyObject({ body: req.body });
		if (Object.keys(body).some((key) => key !== "steps" && key !== "windowId"))
			throw new HttpError(
				400,
				"Pointer batches accept only steps and windowId."
			);
		const windowId = parseAgentPointerWindowId({ value: body.windowId });
		const parsed = parsePointerBatch({ steps: body.steps });
		if ("error" in parsed) throw new HttpError(400, parsed.error);
		return withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.batch({ ...parsed, windowId, deadline }),
		});
	});

	router.post("/api/claude/pointer/swarm", async (req) => {
		const request = parseSwarmRequest({ body: req.body });
		return withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.swarm({ ...request, deadline }),
		});
	});

	router.get("/api/claude/pointer/state", async (req) => {
		const request = {
			pointerId: parsePointerId({ value: req.query.pointerId }),
			windowId: parseAgentPointerWindowId({ value: req.query.windowId }),
		};
		return await withPointerTimeout({
			timeoutMs,
			work: async () => await handlers.getState(request),
		});
	});

	router.get("/api/claude/windows", async () => {
		return await withPointerTimeout({ timeoutMs, work: handlers.listWindows });
	});

	router.post("/api/claude/windows/focus", async (req) => {
		const focusWindow = handlers.focusWindow;
		if (!focusWindow) {
			throw new HttpError(501, "Focusing a window is not supported");
		}
		const request = {
			windowId: parseAgentPointerWindowId({ value: req.body?.windowId }),
		};
		return await withPointerTimeout({
			timeoutMs,
			work: async () => await focusWindow(request),
		});
	});

	router.post("/api/claude/pointer/move", async (req) => {
		const request = parseTargetRequest({ body: req.body, action: "move" });
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.move({ ...request, deadline }),
		});
	});

	router.post("/api/claude/pointer/hover", async (req) => {
		const request = parseTargetRequest({ body: req.body, action: "hover" });
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.hover({ ...request, deadline }),
		});
	});

	router.post("/api/claude/pointer/click", async (req) => {
		const request = parseTargetRequest({ body: req.body });
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.click({ ...request, deadline }),
		});
	});

	router.post("/api/claude/pointer/double-click", async (req) => {
		const request = parseTargetRequest({
			body: req.body,
			action: "double-click",
		});
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.doubleClick({ ...request, deadline }),
		});
	});

	router.post("/api/claude/pointer/right-click", async (req) => {
		const request = parseTargetRequest({
			body: req.body,
			action: "right-click",
		});
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.rightClick({ ...request, deadline }),
		});
	});

	router.post("/api/claude/pointer/drag", async (req) => {
		const request = parseDragRequest({ body: req.body });
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.drag({ ...request, deadline }),
		});
	});

	router.post("/api/claude/pointer/scroll", async (req) => {
		const request = parseScrollRequest({ body: req.body });
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.scroll({ ...request, deadline }),
		});
	});

	router.post("/api/claude/pointer/hide", async (req) => {
		const request = {
			windowId: parseAgentPointerWindowId({ value: req.body?.windowId }),
			pointerId: parsePointerId({ value: req.body?.pointerId }),
		};
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.hide({ ...request, deadline }),
		});
	});

	router.get("/api/claude/pointer/ruler-labels", async (req) => {
		const request = {
			windowId: parseAgentPointerWindowId({ value: req.query.windowId }),
		};
		return await withPointerTimeout({
			timeoutMs,
			work: async () => await handlers.rulerLabels(request),
		});
	});

	router.post("/api/claude/pointer/hit-test", async (req) => {
		const request = parseHitTestRequest({ body: req.body });
		return await withPointerTimeout({
			timeoutMs,
			work: async () => await handlers.hitTest(request),
		});
	});

	router.post("/api/claude/pointer/drop-files", async (req) => {
		const request = parseDropFilesRequest({ body: req.body });
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.dropFiles({ ...request, deadline }),
		});
	});

	router.post("/api/claude/keyboard/press", async (req) => {
		const request = parseKeyboardPressRequest(req.body);
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.pressKeys({ ...request, deadline }),
		});
	});

	router.post("/api/claude/keyboard/type", async (req) => {
		const request = parseKeyboardTypeRequest(req.body);
		return await withPointerTimeout({
			timeoutMs,
			work: (deadline) => handlers.typeText({ ...request, deadline }),
		});
	});
}
