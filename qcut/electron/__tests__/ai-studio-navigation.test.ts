import { describe, expect, it } from "vitest";
import { isLoginUrl, isStudioUrl, STUDIO_HOME } from "../ai-studio/navigation";

describe("AI Studio navigation", () => {
	it("keeps cloud project navigation on the exact production origin", () => {
		expect(isStudioUrl({ url: STUDIO_HOME })).toBe(true);
		const url = new URL("/projects/123/canvas?mode=video", STUDIO_HOME).href;
		expect(isStudioUrl({ url })).toBe(true);
	});

	it.each([
		"about:blank",
		"https://embedded-wallet.thirdweb.com/login",
		"https://accounts.google.com/",
		"https://appleid.apple.com/auth/authorize",
		"https://discord.com/oauth2/authorize",
	])("only permits %s in a login popup", (url) => {
		expect(isLoginUrl({ url })).toBe(true);
		expect(isStudioUrl({ url })).toBe(false);
	});

	it.each([
		"app://./index.html",
		"file:///tmp/file",
		"javascript:window.close()",
		"not a URL",
		"blob:https://wzrdagentstudio-qcut.vercel.app/id",
		"http://wzrdagentstudio-qcut.vercel.app/",
		"https://wzrdagentstudio-qcut.vercel.app:8888/",
		"https://wzrdagentstudio-qcut.vercel.app.example.org/",
		"https://wzrdagentstudio-qcut.vercel.app@example.org/",
		"https://thirdweb.com.example.org/",
		"https://notthirdweb.com/",
	])("rejects %s in both contexts", (url) => {
		expect(isStudioUrl({ url })).toBe(false);
		expect(isLoginUrl({ url })).toBe(false);
	});
});
