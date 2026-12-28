import { execFile } from "node:child_process";
import { constants, existsSync, rmSync } from "node:fs";
import { access, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

export const LUMI_HOST = "qcut-independent-effect-gl";
const cameraFile = "qcut-effect-camera.dylib";
const flowFile = "qcut-effect-flow.dylib";
const source = "electron/qcut-independent-effect/lumi-gl.mm";
const execute = promisify(execFile);

export async function compileLumiHost({
	projectRoot,
	outputPath,
}: {
	projectRoot: string;
	outputPath: string;
}) {
	await mkdir(dirname(outputPath), { recursive: true });
	await execute(
		"/usr/bin/xcrun",
		[
			"clang++",
			"-O2",
			"-std=c++17",
			"-fobjc-arc",
			"-framework",
			"OpenGL",
			"-framework",
			"Metal",
			"-framework",
			"Foundation",
			join(projectRoot, source),
			"-o",
			outputPath,
		],
		{ timeout: 90000 }
	);
	const compileLibrary = ({
		name,
		filename,
		flags,
	}: {
		name: string;
		filename: string;
		flags: string[];
	}) =>
		execute(
			"/usr/bin/xcrun",
			[
				...flags,
				"-fvisibility=hidden",
				"-dynamiclib",
				"-install_name",
				"@rpath/" + name,
				join(projectRoot, "electron/qcut-independent-effect", filename),
				"-o",
				join(dirname(outputPath), name),
			],
			{ timeout: 30000 }
		);
	await compileLibrary({
		name: cameraFile,
		filename: "face-epnp.c",
		flags: ["clang", "-O2", "-std=c11", "-ffp-contract=off"],
	});
	await compileLibrary({
		name: flowFile,
		filename: "effect-flow.cpp",
		flags: ["clang++", "-O3", "-std=c++17", "-ffp-contract=on"],
	});
	return outputPath;
}

async function hostLocation() {
	if (process.platform !== "darwin") return null;
	const resources = (process as NodeJS.Process & { resourcesPath?: string })
		.resourcesPath;
	if (resources) {
		const file = join(resources, "bin", LUMI_HOST);
		if (
			await access(file, constants.X_OK).then(
				() => true,
				() => false
			)
		)
			return { file };
	}
	// Restrict source builds to the checkout containing this module.
	const root = [
		resolve(__dirname, "../.."),
		resolve(__dirname, "../../.."),
	].find((dir) => existsSync(join(dir, source)));
	if (!root) return null;
	const tools = await execute("/usr/bin/xcode-select", ["-p"], {
		timeout: 3000,
	}).then(
		() => true,
		() => false
	);
	return tools ? { root } : null;
}
export async function hasLumiHost() {
	return Boolean(await hostLocation());
}

async function resolveBinary() {
	const location = await hostLocation();
	if (!location)
		throw new Error(
			"The QCut GL effect helper is unavailable on this installation."
		);
	if (location.file) return location.file;
	if (!location.root) throw new Error("Missing QCut GL source.");
	const dir = await mkdtemp(join(tmpdir(), "qcut-effect-gl-"));
	try {
		const file = await compileLumiHost({
			projectRoot: location.root,
			outputPath: join(dir, LUMI_HOST),
		});
		process.once("exit", () => rmSync(dir, { recursive: true, force: true }));
		return file;
	} catch (error) {
		await rm(dir, { recursive: true, force: true });
		throw error;
	}
}

async function probeAcceleration() {
	const file = await lumiBinary();
	const { stdout } = await execute(file, ["--renderer"], { timeout: 10_000 });
	switch (stdout.trim()) {
		case "accelerated":
			return true;
		case "software":
			return false;
		default:
			throw new Error("Unknown QCut GL renderer.");
	}
}

let acceleration: Promise<boolean> | undefined;
export function hasAcceleratedLumiRenderer() {
	acceleration ??= probeAcceleration().catch((error) => {
		acceleration = undefined;
		throw error;
	});
	return acceleration;
}

let building: Promise<string> | undefined;
export function lumiBinary() {
	building ??= resolveBinary().catch((error: unknown) => {
		building = undefined;
		throw error;
	});
	return building;
}

// Resolve only alongside the application helper, never from a downloaded model pack.
async function appLibrary({ name }: { name: string }) {
	const file = join(dirname(await lumiBinary()), name);
	return existsSync(file) ? file : undefined;
}

export function faceCameraLibrary() {
	return appLibrary({ name: cameraFile });
}
export function lightingFlowLibrary() {
	return appLibrary({ name: flowFile });
}
