import type { KeyboardEvent } from "react";

/**
 * Native buttons already click on Enter; only Space needs help, and
 * preventDefault stops the native double-fire.
 */
export function clickOnSpace(event: KeyboardEvent<HTMLButtonElement>): void {
	if (event.key !== " ") return;
	event.preventDefault();
	if (event.repeat) return;
	event.currentTarget.click();
}
