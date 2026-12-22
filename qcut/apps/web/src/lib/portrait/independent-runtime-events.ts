const runtimeInstalled = "qcut:beauty-runtime-installed";

export function onBeautyRuntimeInstalled({ refresh }: { refresh: () => void }) {
	window.addEventListener(runtimeInstalled, refresh);
	return () => window.removeEventListener(runtimeInstalled, refresh);
}
