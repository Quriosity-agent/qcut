/**
 * Unified JSON output helpers for the QCut CLI.
 *
 * All CLI commands should use these helpers when --json is passed
 * to ensure a consistent envelope shape across every command.
 *
 * @module electron/native-pipeline/cli/json-output
 */

import {
	OversizedJsonError,
	stringifyJsonForReading,
} from "../../claude/utils/oversized-json.js";
import type { CLIResult } from "./cli-runner/types.js";

export const SCHEMA_VERSION = "1";

export interface JsonOkEnvelope {
	status: "ok";
	command_id?: string;
	duration_ms?: number;
	data: unknown;
}

export interface JsonErrorEnvelope {
	status: "error";
	command_id?: string;
	duration_ms?: number;
	error: string;
	code: string;
	data?: Record<string, unknown>;
}

export interface JsonPendingEnvelope {
	status: "pending";
	jobId: string;
}

export type JsonEnvelope =
	| JsonOkEnvelope
	| JsonErrorEnvelope
	| JsonPendingEnvelope;

/**
 * An envelope as the text the CLI prints: indented, or on one line when
 * the indented text would be too long for a string. A result too large
 * even for that throws an `OversizedJsonError` that says where its bulk is.
 */
function envelopeText(envelope: unknown): string {
	return stringifyJsonForReading({
		value: envelope,
		what: "This command's result",
	}).text;
}

/** Print a successful JSON result to stdout. */
export function jsonOk(
	data: unknown,
	commandId?: string,
	durationMs?: number
): void {
	const envelope: JsonOkEnvelope = { status: "ok", data };
	if (commandId) envelope.command_id = commandId;
	if (durationMs !== undefined) envelope.duration_ms = durationMs;
	process.stdout.write(`${envelopeText(envelope)}\n`);
}

/** Print a JSON error to stdout with optional partial-result data. */
export function jsonError(
	msg: string,
	code: string,
	data?: Record<string, unknown>,
	commandId?: string,
	durationMs?: number
): void {
	const envelope: JsonErrorEnvelope = { status: "error", error: msg, code };
	if (commandId) envelope.command_id = commandId;
	if (durationMs !== undefined) envelope.duration_ms = durationMs;
	if (data && Object.keys(data).length > 0) {
		envelope.data = data;
	}
	process.stdout.write(`${envelopeText(envelope)}\n`);
}

/**
 * Announce an async job that a polling command is about to wait for. It goes
 * to stderr: stdout stays one JSON document (the final result), which is
 * what `json.loads(stdout)` style callers expect, and the job id is still
 * visible on the terminal, and in the final result, for `export status`
 * or `export cancel`.
 */
export function jsonPending(jobId: string): void {
	const envelope: JsonPendingEnvelope = { status: "pending", jobId };
	process.stderr.write(`${JSON.stringify(envelope, null, 2)}\n`);
}

/** Options for enriching JSON output with correlation and timing metadata. */
export interface JsonResultMeta {
	command_id?: string;
	duration_ms?: number;
	[key: string]: unknown;
}

/**
 * Shared helper to emit a CLIResult as a JSON envelope.
 *
 * The envelope nests the command's own payload two levels down
 * (`.data.data`). `flat` prints that payload alone instead, for callers that
 * only want one value; failures keep the full error envelope either way.
 */
export function emitJsonResult(
	command: string,
	result: CLIResult,
	extra?: JsonResultMeta,
	options?: { flat?: boolean }
): void {
	if (result.success) {
		const { success: _, ...rest } = result;
		try {
			if (options?.flat) {
				const payload = rest.data !== undefined ? rest.data : rest;
				process.stdout.write(`${envelopeText(payload)}\n`);
				return;
			}
			jsonOk(
				{ schema_version: SCHEMA_VERSION, command, ...rest },
				extra?.command_id,
				extra?.duration_ms
			);
		} catch (error) {
			if (!(error instanceof OversizedJsonError)) throw error;
			// The command worked; its result cannot be printed. Say that, in
			// the envelope a `--json` caller reads, instead of a bare
			// "Invalid string length".
			jsonError(
				error.message,
				`${command}:result-too-large`,
				undefined,
				extra?.command_id,
				extra?.duration_ms
			);
			process.exitCode = 1;
		}
	} else {
		const { success: _, error, ...rest } = result;
		const { command_id: errCmdId, duration_ms: errDurMs } = extra ?? {};
		jsonError(
			error || "Unknown error",
			`${command}:failed`,
			rest as Record<string, unknown>,
			errCmdId,
			errDurMs
		);
	}
}
