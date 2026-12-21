import type { BrowserWindow } from "electron";
import type {
	AgentKeyboardModifier,
	AgentPointerResult,
} from "../../types/claude-pointer-api.js";
import type { PointerBatchStep } from "../../types/claude-pointer-batch.js";
import { AgentPointerError } from "./agent-pointer-error.js";
import type {
	AgentPointerInput,
	AgentPointerInputSession,
} from "./agent-pointer-input.js";
import { assertInputDeadline } from "./agent-pointer-operation-queue.js";

interface BatchContext {
	win: BrowserWindow;
	input: AgentPointerInput;
	session: AgentPointerInputSession;
}

// capturePage reads the last composited frame. Keep the input session while a
// rejected edit paints, so an immediate failure screenshot sees the field.
async function settleRejectedEdit({
	win,
	session,
}: Pick<BatchContext, "win" | "session">) {
	const remaining = (session.deadline ?? Infinity) - Date.now();
	if (remaining <= 0) return;
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		await Promise.race([
			win.webContents.executeJavaScript(
				"new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))"
			),
			new Promise<void>((resolve) => {
				timer = setTimeout(resolve, Math.min(200, remaining));
			}),
		]);
	} catch {
		// Closing or navigating the window must preserve the original field error.
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}

async function checkField({
	win,
	step,
	focused,
	session,
	expected,
}: {
	win: BrowserWindow;
	step: PointerBatchStep;
	focused: boolean;
	session: AgentPointerInputSession;
	expected?: string;
}) {
	assertInputDeadline(session);
	// Only the read can race a timeout. A delayed result must never trigger more input.
	const point = JSON.stringify([step.x, step.y]);
	const inspect: Promise<unknown> = win.webContents.executeJavaScript(`(()=>{
   const el=document.elementFromPoint(...${point});
   const editable=el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement &&
     ["text","number","search","tel","url","email"].includes(el.type));
   if (!editable || el.readOnly || el.matches(":disabled") || (${focused} && el!==document.activeElement)) return false;
   return ${expected !== undefined} ? el.value : true;
 })()`);
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const { deadline } = session;
		const value =
			deadline === undefined
				? await inspect
				: await Promise.race([
						inspect,
						new Promise<never>((_, reject) => {
							timer = setTimeout(
								() =>
									reject(
										new AgentPointerError({
											statusCode: 504,
											message: "Field inspection timed out.",
										})
									),
								Math.max(0, deadline - Date.now())
							);
						}),
					]);
		assertInputDeadline(session);
		if (value === false)
			throw new AgentPointerError({
				statusCode: 409,
				message: focused
					? "Expected the clicked field to have focus."
					: "Expected an editable text or numeric field.",
			});
		if (value !== (expected ?? true))
			throw new AgentPointerError({
				statusCode: 409,
				message: "Field did not accept the requested value.",
			});
	} finally {
		if (timer !== undefined) clearTimeout(timer);
	}
}

async function fill({
	win,
	input,
	session,
	step,
}: { step: PointerBatchStep & { action: "fill" } } & BatchContext) {
	const press = async ({
		key,
		modifiers = [],
	}: {
		key: string;
		modifiers?: AgentKeyboardModifier[];
	}) => {
		await input.sendKey({ session, type: "keyDown", key, modifiers });
		await input.sendKey({ session, type: "keyUp", key, modifiers });
	};
	const check = () => checkField({ win, step, session, focused: true });
	await check();
	await press({
		key: "a",
		modifiers: [process.platform === "darwin" ? "Meta" : "Control"],
	});
	await check();
	// Textarea values use LF, including when the source came from a Windows subtitle.
	const text = step.text.replace(/\r\n?/g, "\n");
	if (text.length) await input.insertText({ session, text });
	else await press({ key: "Backspace" });
	await checkField({ win, step, session, focused: true, expected: text });
	await press({ key: "Tab" });
}

export async function runPointerBatch({
	steps,
	click,
	win,
	input,
	session,
}: BatchContext & {
	steps: PointerBatchStep[];
	click: (step: PointerBatchStep) => Promise<AgentPointerResult>;
}) {
	for (const point of steps) input.assertInsideViewport({ point });
	const results: Array<{
		step: number;
		action: PointerBatchStep["action"];
		result: AgentPointerResult;
		durationMs: number;
	}> = [];
	const run = async ({ index }: { index: number }): Promise<typeof results> => {
		if (index === steps.length) return results;
		const step = steps[index];
		const started = Date.now();
		try {
			assertInputDeadline(session);
			if (step.action === "fill")
				await checkField({ win, step, session, focused: false });
			const result = await click(step);
			if (step.action === "fill") await fill({ win, input, session, step });
			results.push({
				step: index + 1,
				action: step.action,
				result,
				durationMs: Date.now() - started,
			});
		} catch (error) {
			if (
				step.action === "fill" &&
				error instanceof AgentPointerError &&
				error.statusCode === 409
			) {
				await settleRejectedEdit({ win, session });
			}
			const message = error instanceof Error ? error.message : "Input failed";
			throw new AgentPointerError({
				statusCode: error instanceof AgentPointerError ? error.statusCode : 500,
				message: `Pointer batch stopped at step ${index + 1} after ${results.length} completed. ${message}`,
			});
		}
		return run({ index: index + 1 });
	};
	return run({ index: 0 });
}
