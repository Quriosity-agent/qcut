// Only the downloader needs GitHub authentication. Worker environments cross into external runtimes.
export function modelWorkerEnvironment({
	environment = process.env,
}: {
	environment?: NodeJS.ProcessEnv;
} = {}): NodeJS.ProcessEnv {
	return Object.fromEntries(
		Object.entries(environment).filter(
			([name]) =>
				!/^(?:GH|GITHUB)_(?:(?:ENTERPRISE_)?TOKEN|CONFIG_DIR)$/i.test(name)
		)
	);
}
