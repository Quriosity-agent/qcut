import type { createBeautyLabIndependentProvider } from "./beauty-lab-independent.js";

type Provider = ReturnType<typeof createBeautyLabIndependentProvider>;
interface Paths {
	runtimeRoot: string;
	python: string;
}
interface Generation extends Paths {
	provider: Provider;
	users: number;
}

// The menu can publish a replacement while a timeline frame or inspection is in flight.
// Keep that worker alive until its last caller finishes.
export function createLiveBeautyProvider({
	resolve,
	create,
}: {
	resolve: () => Paths;
	create: (paths: Paths) => Provider;
}): Provider {
	const generations = new Set<Generation>();
	let current: Generation | undefined;
	let disposed = false;

	async function retire({ generation }: { generation: Generation }) {
		if (
			generation !== current &&
			!generation.users &&
			generations.delete(generation)
		)
			await generation.provider.dispose();
	}
	async function use<T>({
		run,
	}: {
		run: (provider: Provider) => Promise<T>;
	}): Promise<T> {
		if (disposed) throw new Error("Independent beauty provider disposed");
		const paths = resolve();
		const previous = current;
		if (
			!current ||
			current.runtimeRoot !== paths.runtimeRoot ||
			current.python !== paths.python
		) {
			current = { ...paths, provider: create(paths), users: 0 };
			generations.add(current);
		}
		const generation = current;
		generation.users++;
		try {
			if (previous && previous !== generation)
				await retire({ generation: previous });
			if (disposed) throw new Error("Independent beauty provider disposed");
			return await run(generation.provider);
		} finally {
			generation.users--;
			await retire({ generation });
		}
	}

	return {
		inspect: (options) => use({ run: (provider) => provider.inspect(options) }),
		inspectProfile: (options) =>
			use({ run: (provider) => provider.inspectProfile(options) }),
		render: (options) => use({ run: (provider) => provider.render(options) }),
		cancel: (options) => {
			for (const { provider } of generations)
				if (provider.cancel(options).cancelled) return { cancelled: true };
			return { cancelled: false };
		},
		async dispose() {
			disposed = true;
			const closing = Array.from(generations, ({ provider }) =>
				provider.dispose()
			);
			generations.clear();
			await Promise.all(closing);
		},
	};
}
