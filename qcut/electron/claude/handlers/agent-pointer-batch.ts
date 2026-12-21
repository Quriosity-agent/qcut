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

async function checkField({
	win,
	step,
	focused,
}: {
	win: BrowserWindow;
	step: PointerBatchStep;
	focused: boolean;
}) {
	// Only numeric coordinates enter the renderer. Text always travels through input events.
	const point = JSON.stringify([step.x, step.y]);
	const editable: unknown = await win.webContents.executeJavaScript(`(()=>{
 const el=document.elementFromPoint(...${point});
 return (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement &&
 ["text","number","search","tel","url","email"].includes(el.type))) &&
 !el.readOnly && !el.matches(":disabled") && (!${focused} || el===document.activeElement);
 })()`);
	if (editable !== true)
		throw new AgentPointerError({
			statusCode: 409,
			message: focused
				? "Expected the clicked field to have focus."
				: "Expected an editable text or numeric field.",
		});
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
	const check = () => checkField({ win, step, focused: true });
	await check();
	await press({
		key: "a",
		modifiers: [process.platform === "darwin" ? "Meta" : "Control"],
	});
	await check();
	if (step.text.length) await input.insertText({ session, text: step.text });
	else await press({ key: "Backspace" });
	await check();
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
				await checkField({ win, step, focused: false });
			const result = await click(step);
			if (step.action === "fill") await fill({ win, input, session, step });
			results.push({
				step: index + 1,
				action: step.action,
				result,
				durationMs: Date.now() - started,
			});
		} catch (error) {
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
