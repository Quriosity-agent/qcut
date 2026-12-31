// @vitest-environment node
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import profile from "../beauty-lab-runtime-payload.json";
import { verifyIndependentBeautyRuntime } from "../beauty-lab/beauty-lab-runtime-payload";

let directory: string;
const sourceManifestSha256 = "a".repeat(64);
const bytes = Buffer.from("validated");
const file = {
	path: "research/model.onnx",
	bytes: bytes.length,
	sha256: createHash("sha256").update(bytes).digest("hex"),
};
const requirements = {
	schemaVersion: 1,
	profile: "fixture",
	sourceManifestSha256,
	files: [file],
};
beforeEach(async () => {
	directory = await mkdtemp(path.join(os.tmpdir(), "beauty-runtime-test-"));
	await mkdir(path.join(directory, "research"));
	await writeFile(path.join(directory, file.path), bytes);
});
afterEach(async () => {
	await rm(directory, {
		recursive: true,
		force: true,
		maxRetries: 10,
		retryDelay: 100,
	});
});
function verify({ payload = requirements }: { payload?: unknown } = {}) {
	return verifyIndependentBeautyRuntime({
		runtimeRoot: directory,
		sourceManifestSha256,
		requirements: payload,
	});
}
describe("independent runtime payload", () => {
	it("verifies exact bytes and reports the installed profile", async () => {
		await expect(verify()).resolves.toEqual({
			profile: "fixture",
			verifiedFiles: 1,
			verifiedBytes: bytes.length,
		});
	});
	it("checks the shipped profile matches the source snapshot", async () => {
		const source = await import(
			"../../research/independent-beauty/source-manifest.json"
		);
		const { readFile } = await import("node:fs/promises");
		expect(profile.sourceManifestSha256).toBe(
			createHash("sha256")
				.update(
					await readFile(
						new URL(
							"../../research/independent-beauty/source-manifest.json",
							import.meta.url
						)
					)
				)
				.digest("hex")
		);
		const files = [...source.default.files, ...source.default.generatedFiles];
		expect(files).toHaveLength(582);
		expect(new Set(files.map(({ path }) => path)).size).toBe(files.length);
		expect(source.default.generatedFiles.map(({ path: name }) => name)).toEqual(
			expect.arrayContaining([
				"research/face_windows.py",
				"research/tests/test_face_windows.py",
				"research/effect_face_alignment.py",
				"research/effect_head.py",
				"research/effect_head_worker.py",
				"research/effect_depth_worker.py",
				"research/effect_orbit_worker.py",
				"research/effect_dense_fitting.py",
				"research/effect_expression.py",
				"research/effect_iris.py",
				"research/tests/test_effect_expression.py",
				"research/effect_motion_worker.py",
				"research/tests/test_effect_motion_worker.py",
				"research/effect_baoman.py",
				"research/effect_doodle_worker.py",
				"research/effect_expression_head.py",
				"research/effect_fitting.py",
				"research/effect_light_flow.py",
				"research/effect_light_sequence.py",
				"research/effect_mask_network.py",
				"research/effect_parsing_sequence.py",
				"research/effect_portrait_attributes.py",
				"research/effect_makeup_styles.py",
				"research/effect_portrait_flow.py",
				"research/effect_segment_worker.py",
				"research/effect_style_session.py",
				"research/tests/test_effect_doodle_worker.py",
				"research/tests/test_effect_face_alignment.py",
				"research/tests/test_effect_face_epnp.py",
				"research/tests/test_effect_face_partial.py",
				"research/tests/test_effect_face_ssd.py",
				"research/tests/test_effect_face_transform.py",
				"research/tests/test_effect_light_flow.py",
				"research/tests/test_effect_light_sequence.py",
				"research/tests/test_effect_lighting_kernel.py",
				"research/tests/test_effect_parsing_sequence.py",
				"research/tests/test_effect_portrait_attributes.py",
				"research/tests/test_effect_makeup_styles.py",
				"research/tests/test_effect_portrait_flow.py",
				"research/tests/test_effect_segment_worker.py",
				"research/tests/test_effect_style_session.py",
				"research/effect_fitting_camera.py",
				"research/tests/test_effect_fitting_camera.py",
				"research/tests/test_effect_head.py",
				"research/tests/test_effect_depth_worker.py",
				"research/tests/test_effect_eye_makeup.py",
				"research/tests/test_effect_dense_fitting.py",
				"research/effect_body_pose.py",
				"research/effect_body_worker.py",
				"research/effect_body_peaks.py",
				"research/effect_body_affinity.py",
				"research/tests/test_effect_body_pose.py",
				"research/effect_face_ssd.py",
				"research/effect_face_epnp.py",
				"research/body_video_models.py",
				"research/tests/test_body_video_models.py",
				"research/filter_skin_sampling.py",
				"research/filter_skin_worker.py",
				"research/filter_portrait.py",
				"research/filter_portrait_flow.py",
				"research/filter_video_matte.py",
				"research/tests/test_filter_video_matte.py",
				"research/filter_scene_worker.py",
				"research/tests/test_filter_scene_worker_protocol.py",
				"research/filter_portrait_head.py",
				"research/tests/test_filter_portrait_head.py",
				"research/tests/test_algorithm_frame.py",
				"research/effect_face_camera.py",
				"research/tests/test_effect_face_camera.py",
				"research/effect_face_worker.py",
				"research/effect_detail.py",
				"research/tests/test_effect_detail.py",
				"research/effect_mesh.py",
				"research/tests/test_effect_mesh.py",
				"research/effect_avatar.py",
				"research/tests/test_effect_avatar.py",
				"research/effect_focus.py",
				"research/tests/test_effect_focus.py",
				"research/tests/test_effect_face_worker.py",
				"research/tests/test_effect_fitting.py",
				"research/tests/test_effect_panel_mesh.py",
				"research/effect_panel_mesh.py",
				"research/tests/test_effect_camera_alignment.py",
				"research/tests/test_filter_portrait_flow.py",
				"research/tests/test_filter_scene_worker.py",
				"research/filter_skin_sequence.py",
				"research/filter_skin_coreml.py",
				"research/tests/test_filter_skin_worker.py",
				"research/tests/test_filter_skin_sequence.py",
				"research/tests/test_filter_skin_v50.py",
				"research/tests/test_filter_skin_coreml.py",
				"research/body_coreml_capability.py",
				"research/body_coreml_capability_worker.py",
				"research/tests/test_body_coreml_capability.py",
				"research/tests/test_body_coreml_capability_worker.py",
				"research/detection_order.py",
				"research/pipeline_source_png.py",
				"research/tests/test_pipeline_source_png.py",
				"research/tests/test_detection_order.py",
				"research/detection_resize.py",
				"research/tests/test_body_algorithm_raster.py",
				"research/tests/test_detection_resize.py",
				"research/alignment_ordinary_sampling.py",
				"research/body_algorithm_size.py",
				"research/body_composition/joint_groups.py",
				"research/body_composition/segmentation_mask.py",
				"research/body_skeleton_identity.py",
				"research/tests/test_alignment_ordinary_sampling.py",
				"research/tests/test_body_algorithm_size.py",
				"research/tests/test_body_face_resize.py",
				"research/tests/test_body_joint_groups.py",
				"research/tests/test_body_neck_degenerate.py",
				"research/tests/test_body_segmentation_mask.py",
				"research/tests/test_body_sequence_render.py",
				"research/tests/test_body_sequence_resize_checkpoint.py",
				"research/tests/test_body_skeleton_identity.py",
				"research/body_composition/native_reset.py",
				"research/body_control_events.py",
				"research/tests/test_body_control_events.py",
				"research/tests/test_body_native_reset_fields.py",
				"research/tests/test_body_sequence_native_reset.py",
				"research/tests/test_body_sequence_checkpoint_compatibility.py",
				"research/body_composition/native_video.py",
				"research/body_composition/vertex_history.py",
				"research/tests/test_body_composition_absent.py",
				"research/tests/test_body_composition_native_video.py",
				"research/tests/test_body_vertex_history.py",
				"research/body_smart_render.py",
				"research/body_smart_candidate.py",
				"research/body_video_face_sequence.py",
				"research/body_face_matching.py",
				"research/body_face_slots.py",
				"research/body_face_duplicates.py",
				"research/alignment_probability.py",
				"research/body_sequence_render.py",
				"research/manual_body_zoom_geometry.py",
				"research/body_mesh_metal.swift",
				"research/face_selection_reference.py",
				"research/manual_body_slim_field.json",
				"research/source_face_confirmation.py",
				"research/tests/test_face_identity_no_effect.py",
				"research/tests/test_face_selection_reference.py",
				"research/tests/test_source_face_confirmation.py",
				"research/tests/test_body_face_matching.py",
				"research/tests/test_body_face_duplicates.py",
				"research/tests/test_alignment_probability.py",
			])
		);
		expect(profile.files).toHaveLength(363);
		// The smart body's private body networks.
		expect(
			profile.files.some(
				({ path: name }) => name === "research/body-skeleton-v1.npz"
			)
		).toBe(true);
		expect(
			profile.files.some(
				({ path: name }) => name === "research/skin-mask-integer-128x224.onnx"
			)
		).toBe(true);
		expect(
			profile.files.some(
				({ path: name }) => name === "research/skin-mask-integer-128x240.onnx"
			)
		).toBe(true);
		expect(
			profile.files.some(({ path: name }) => name.startsWith("Frameworks/"))
		).toBe(false);
		expect(new Set(profile.files.map(({ path: name }) => name)).size).toBe(
			profile.files.length
		);
		expect(
			profile.files.some(({ path: name }) =>
				name.endsWith("AmazingFeature_3/image/filter.png")
			)
		).toBe(true);
	});
	it("rejects incomplete installations with the failing path", async () => {
		await rm(path.join(directory, file.path));
		await expect(verify()).rejects.toThrow("research/model.onnx");
	});
	it("rejects corrupted same-size bytes", async () => {
		await writeFile(
			path.join(directory, file.path),
			Buffer.alloc(bytes.length)
		);
		await expect(verify()).rejects.toThrow("SHA-256");
	});
	it("rejects truncated bytes", async () => {
		await writeFile(path.join(directory, file.path), "short");
		await expect(verify()).rejects.toThrow("size");
	});
	it("rejects directories in place of files", async () => {
		await rm(path.join(directory, file.path));
		await mkdir(path.join(directory, file.path));
		await expect(verify()).rejects.toThrow("regular payload file");
	});
	it("rejects a mismatched source profile before disk inspection", async () => {
		await expect(
			verify({
				payload: { ...requirements, sourceManifestSha256: "b".repeat(64) },
			})
		).rejects.toThrow("match engine source");
	});
	it.each([
		"../escape",
		"/absolute",
		"research/../escape",
		"research//model",
		"research/./model",
		"research/a\\b",
		"research/C:drive",
		"output/model",
	])("rejects invalid profile path %s", async (name) => {
		await expect(
			verify({ payload: { ...requirements, files: [{ ...file, path: name }] } })
		).rejects.toThrow("profile path");
	});
	it("rejects duplicate entries", async () => {
		await expect(
			verify({ payload: { ...requirements, files: [file, file] } })
		).rejects.toThrow("profile path");
	});
	it.each([
		-1,
		256 * 1024 * 1024 + 1,
	])("rejects an invalid size %s", async (size) => {
		await expect(
			verify({
				payload: { ...requirements, files: [{ ...file, bytes: size }] },
			})
		).rejects.toThrow();
	});
	it("verifies legitimate empty metadata files", async () => {
		await writeFile(path.join(directory, file.path), "");
		await expect(
			verify({
				payload: {
					...requirements,
					files: [
						{ ...file, bytes: 0, sha256: createHash("sha256").digest("hex") },
					],
				},
			})
		).resolves.toMatchObject({ verifiedFiles: 1, verifiedBytes: 0 });
	});
	it("rejects empty profiles", async () => {
		await expect(
			verify({ payload: { ...requirements, files: [] } })
		).rejects.toThrow();
	});
	it.skipIf(process.platform === "win32")(
		"accepts external directory links",
		async () => {
			await symlink(
				path.join(directory, "research"),
				path.join(directory, "Models")
			);
			await expect(
				verify({
					payload: {
						...requirements,
						files: [{ ...file, path: "Models/model.onnx" }],
					},
				})
			).resolves.toMatchObject({ verifiedFiles: 1 });
		}
	);
	it.skipIf(process.platform === "win32")(
		"rejects file links even when bytes match",
		async () => {
			await symlink(
				path.join(directory, file.path),
				path.join(directory, "research/link.onnx")
			);
			await expect(
				verify({
					payload: {
						...requirements,
						files: [{ ...file, path: "research/link.onnx" }],
					},
				})
			).rejects.toThrow("regular payload file");
		}
	);
	it("aggregates failures deterministically and limits diagnostics", async () => {
		const files = Array.from({ length: 12 }, (_, index) => ({
			...file,
			path: `research/missing-${String(index).padStart(2, "0")}`,
		}));
		await expect(
			verify({ payload: { ...requirements, files } })
		).rejects.toThrow(/incomplete \(12 files\): research\/missing-00/);
		await expect(
			verify({ payload: { ...requirements, files } })
		).rejects.not.toThrow("missing-08");
	});
});
