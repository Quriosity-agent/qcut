/** Insert the live portrait between authored layers, counted back to front. */
export interface FaceMaterial {
	behind: number;
	threshold: number;
	feather: number;
	/** First source covers the canvas independently of face acquisition. */
	backdrop?: boolean;
}

function portraitCutout({ threshold, feather }: FaceMaterial) {
	const center = (threshold - 0.5) * 0.8;
	const low = Math.min(0.98, Math.max(0.01, 0.49 + center - 0.48 * feather));
	const high = Math.min(0.99, Math.max(0.011, 0.5 + center + 0.48 * feather));
	// Native feather offsets are output pixels, even for a reduced matte.
	return `
 vec2 matteUv=vec2(vUv.x,1.-vUv.y);
 vec2 tap=${(10 * feather).toFixed(8)}/vec2(textureSize(baseImage,0));
 float maskSum=0.;
 for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++)
    maskSum+=texture(portrait,matteUv+vec2(x,y)*tap).r;
 float coverage=smoothstep(${low.toFixed(8)},${high.toFixed(8)},maskSum/9.);
 vec4 subject=roundEven(255.*base*coverage)/255.;
 accum=roundEven(255.*(subject+accum*(1.-subject.a)))/255.;`;
}

function canvasFill({ source }: { source: number }) {
	return `
 vec2 canvas=vec2(textureSize(baseImage,0));
 vec2 image=vec2(textureSize(tex${source},0));
 vec2 ratio=canvas/image;
 vec2 uv=vec2(.5)+vec2(1.,-1.)*(vUv-.5)*ratio/max(ratio.x,ratio.y);
 vec4 fill=roundEven(255.*texture(tex${source},uv))/255.;
 accum=roundEven(255.*(fill+accum*(1.-fill.a)))/255.;`;
}

export function faceMaterialDraw({
	sources,
	material,
}: {
	sources: readonly number[];
	material: FaceMaterial;
}) {
	const { behind, threshold, feather, backdrop } = material;
	if (
		!Number.isInteger(behind) ||
		behind < 1 ||
		behind > sources.length ||
		sources.length > 4 ||
		sources.some(
			(index) => !Number.isInteger(index) || index < 0 || index > 3
		) ||
		![threshold, feather].every(
			(value) => Number.isFinite(value) && value >= 0 && value <= 1
		)
	)
		throw new RangeError("Invalid face material layout.");
	const draws = ["accum=base;"];
	for (const [index, source] of sources.entries()) {
		if (backdrop && index === 0) {
			draws.push(canvasFill({ source }));
		} else {
			// The sprite target is RGBA8 and transparent until it is blended over the stack.
			draws.push(`{
 vec4 underneath=accum;
 accum=vec4(0.);
 drawSprite(tex${source},${index * 4},qClock[${index}],false);
 accum=roundEven(255.*(accum+underneath*(1.-accum.a)))/255.;
}`);
		}
		if (index + 1 === behind) draws.push(portraitCutout(material));
	}
	return draws.join("\n");
}
