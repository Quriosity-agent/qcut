export const STUDIO_HOME = "https://wzrdagentstudio-qcut.vercel.app/home";
const studioOrigin = new URL(STUDIO_HOME).origin;

export function isStudioUrl({ url }: { url: string }): boolean {
	try {
		const target = new URL(url);
		return (
			target.protocol === "https:" &&
			target.origin === studioOrigin &&
			!target.username &&
			!target.password
		);
	} catch {
		return false;
	}
}

// Thirdweb can open a blank window before sending it to the identity provider.
export function isLoginUrl({ url }: { url: string }): boolean {
	if (url === "about:blank" || isStudioUrl({ url })) return true;
	try {
		const target = new URL(url);
		if (
			target.protocol !== "https:" ||
			target.port ||
			target.username ||
			target.password
		) {
			return false;
		}
		return (
			target.hostname.endsWith(".thirdweb.com") ||
			[
				"thirdweb.com",
				"accounts.google.com",
				"appleid.apple.com",
				"discord.com",
			].includes(target.hostname)
		);
	} catch {
		return false;
	}
}
