import { link, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

async function checkLinks({ folder }: { folder: string }) {
	const probe = path.join(folder, "probe");
	await writeFile(probe, "", { flag: "wx" });
	try {
		await link(probe, path.join(folder, "probe-link"));
	} catch (cause) {
		if (
			!(cause instanceof Error) ||
			!("code" in cause) ||
			!["ENOTSUP", "EOPNOTSUPP", "EPERM", "ENOSYS", "EXDEV"].includes(
				String(cause.code)
			)
		)
			throw cause;
		throw new Error(
			"Cannot create hard links at this destination. Choose another folder or use --replace if overwriting is acceptable.",
			{ cause }
		);
	}
}

export async function publishSceneMask<T>({
	output,
	replace,
	signal,
	produce,
}: {
	output: string;
	replace: boolean;
	signal: AbortSignal;
	produce: (options: { file: string }) => Promise<T>;
}) {
	signal.throwIfAborted();
	const parent = path.dirname(output);
	await mkdir(parent, { recursive: true });
	const folder = await mkdtemp(path.join(parent, ".qcut-mask-"));
	try {
		if (!replace) await checkLinks({ folder });
		signal.throwIfAborted();
		const file = path.join(folder, "mask" + path.extname(output).toLowerCase());
		const result = await produce({ file });
		signal.throwIfAborted();
		// A destination created during rendering must win the no-replace race.
		if (replace) await rename(file, output);
		else await link(file, output);
		return result;
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}
