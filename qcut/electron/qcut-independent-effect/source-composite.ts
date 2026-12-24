import type { EffectSession } from "./session.js";

export function sourceOverStage({
	layer,
	flipRenderedY = false,
}: {
	layer: number;
	flipRenderedY?: boolean;
}) {
	const uv = flipRenderedY ? "vec2(vUv.x,1.-vUv.y)" : "vUv";
	return {
		source: `#version 410 core
in vec2 vUv;
out vec4 pixel;
uniform sampler2D original, rendered;
void main(){
  vec4 top=texture(rendered,${uv});
  pixel=top+texture(original,vUv)*(1.-top.a);
}`,
		inputs: { original: 0, rendered: layer },
		uniforms: {},
	};
}
type Coverage = "premultiplied" | "source-alpha";

// The first blend writes RGBA8 with the same source factor on all four channels.
// The compositor then draws that result over the current input, even during a hold.
export function finishComposite({
	input,
	output,
	coverage,
}: {
	input: Uint8Array;
	output: Uint8Array;
	coverage: Coverage;
}) {
	if (input.length !== output.length || output.length % 4)
		throw new Error("Invalid composite frame.");
	const straight = coverage === "source-alpha";
	for (let i = 3; i < output.length; i += 4) {
		const alpha = output[i];
		if (alpha === 255) continue;
		const inverse =
			255 - (straight ? Math.round((alpha * alpha) / 255) : alpha);
		for (let c = i - 3; c <= i; c++) {
			const foreground = straight
				? Math.round((output[c] * alpha) / 255)
				: output[c];
			output[c] = Math.min(
				255,
				foreground + Math.round((input[c] * inverse) / 255)
			);
		}
	}
	return output;
}

export function sourceComposite({
	session,
	coverage,
}: {
	session: EffectSession;
	coverage: Coverage;
}): EffectSession {
	return {
		async draw(frame) {
			const rendered = await session.draw(frame);
			const output =
				rendered.buffer === frame.input.buffer
					? Uint8Array.from(rendered)
					: rendered;
			return finishComposite({ input: frame.input, output, coverage });
		},
		close: () => session.close(),
	};
}
