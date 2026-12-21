import { expect, type Locator, type Page } from "@playwright/test";

interface Target {
	locator: Locator;
	pointerId: string;
}
export interface PointerActions {
	click: (target: Target) => Promise<void>;
	fill: (target: Target & { value: string }) => Promise<void>;
}
export const inputModes = [
	"playwright",
	"single",
	"named",
	"instant-single",
	"instant-named",
	"batch",
] as const;

export async function pointerPoint({ locator }: { locator: Locator }) {
	return locator.evaluate((element) => {
		let rect = element.getBoundingClientRect();
		if (
			!element.contains(
				document.elementFromPoint(
					rect.x + rect.width / 2,
					rect.y + rect.height / 2
				)
			)
		) {
			element.scrollIntoView({
				block: "center",
				inline: "nearest",
				behavior: "instant",
			});
			rect = element.getBoundingClientRect();
		}
		const x = Math.floor(rect.x + rect.width / 2);
		const y = Math.floor(rect.y + rect.height / 2);
		if (
			!element.contains(document.elementFromPoint(x, y)) ||
			element.matches(":disabled")
		)
			throw new Error(
				`Unreachable pointer target at ${x},${y}: ${element.outerHTML.slice(0, 180)}`
			);
		return { x, y };
	});
}

export function inOrder<T>({
	items,
	run,
}: {
	items: T[];
	run: (item: T) => Promise<unknown>;
}) {
	return items.reduce<Promise<void>>(
		(done, item) =>
			done.then(async () => {
				await run(item);
			}),
		Promise.resolve()
	);
}

export function benchmarkRounds() {
	const count = Number(process.env.QCUT_POINTER_ROUNDS ?? 1);
	if (!Number.isSafeInteger(count) || count < 1 || count > 30)
		throw new Error("QCUT_POINTER_ROUNDS must be 1 to 30");
	return count;
}

export function createWorkflowInput({
	apiPort,
	apiToken,
	mode,
}: {
	apiPort: number;
	apiToken: string;
	mode: (typeof inputModes)[number];
}) {
	const ids = new Set<string>();
	const virtual = mode !== "playwright";
	const named =
		mode === "batch" || mode === "named" || mode === "instant-named";
	const instant =
		mode === "batch" || mode === "instant-single" || mode === "instant-named";
	async function post({
		route,
		body,
	}: {
		route: string;
		body: Record<string, unknown>;
	}) {
		const response = await fetch(
			`http://127.0.0.1:${apiPort}/api/claude/${route}`,
			{
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiToken}`,
					"Content-Type": "application/json",
				},
				body: JSON.stringify(body),
				signal: AbortSignal.timeout(15000),
			}
		);
		const result = await response.json();
		if (!response.ok || result.success === false)
			throw new Error(`${route} ${response.status}: ${JSON.stringify(result)}`);
	}
	async function click({ locator, pointerId }: Target) {
		ids.add(pointerId);
		if (!virtual) return locator.click();

		const point = await pointerPoint({ locator });
		await post({
			route: "pointer/click",
			body: {
				...point,
				pointerId: named ? pointerId : undefined,
				durationMs: instant ? 0 : undefined,
				holdMs: instant ? 0 : undefined,
			},
		});
	}
	const actions: PointerActions = {
		click,
		async fill({ locator, pointerId, value }) {
			if (!virtual) {
				await locator.fill(value);
				await locator.press("Tab");
				return;
			}
			if (mode === "batch") {
				ids.add(pointerId);
				const point = await pointerPoint({ locator });
				await post({
					route: "pointer/batch",
					body: {
						steps: [{ ...point, action: "fill", text: value, pointerId }],
					},
				});
				return;
			}
			await click({ locator, pointerId });
			await expect(locator).toBeFocused();
			await post({
				route: "keyboard/press",
				body: {
					holdMs: instant ? 0 : undefined,
					keys: [process.platform === "darwin" ? "Meta+a" : "Control+a"],
				},
			});
			await post({ route: "keyboard/type", body: { text: value } });
			await post({
				route: "keyboard/press",
				body: { keys: ["Tab"], holdMs: instant ? 0 : undefined },
			});
		},
	};
	return {
		actions,
		async verify({ page }: { page: Page }) {
			if (!virtual) return;
			const cursors = page.getByTestId("agent-pointer-cursor");
			await expect(cursors).toHaveCount(named ? ids.size : 1);
			if (named) {
				expect(ids.size).toBeGreaterThan(1);
				expect(
					await cursors.evaluateAll((nodes) =>
						nodes.map((n) => n.getAttribute("data-pointer-id")).sort()
					)
				).toEqual([...ids].sort());
			}
		},
		async clear({ page }: { page: Page }) {
			if (!virtual) return;
			await post({ route: "pointer/hide", body: {} });
			await expect(page.getByTestId("agent-pointer-cursor")).toHaveCount(0);
		},
	};
}
