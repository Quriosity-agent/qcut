import { layerShader, type FrameTime } from "./layer-composition.js";
import { PLAYER_BANDS } from "./player-spectrum.js";
import type { VectorTrack } from "./layer-vector-tracks.js";

export function playerPoints({ spectrum }: Pick<FrameTime, "spectrum">) {
	const points = new Float32Array(3 * PLAYER_BANDS);
	if (!spectrum) return points;
	if (
		spectrum.length !== PLAYER_BANDS ||
		spectrum.some((v) => !Number.isFinite(v) || v < 0 || v > Math.fround(1.2))
	)
		throw new RangeError("Invalid player spectrum.");
	const last = PLAYER_BANDS - 1;
	const extrema = [0, 1];
	for (let i = 2; i <= last; i++) {
		const rising = spectrum[i] > spectrum[i - 1];
		if (i < last - 1 && rising === spectrum[i - 1] > spectrum[i - 2])
			extrema.pop();
		extrema.push(i);
	}
	let count = 0;
	for (const i of extrema) {
		const x = Math.fround(i / last);
		if (count) {
			const height = points[count * 3 - 2];
			const dx = x - points[count * 3 - 3];
			if (
				dx <= 0.04 * height ||
				Math.hypot(dx, spectrum[i] - height) <= 0.7 * height
			)
				continue;
		}
		points[count * 3] = x;
		points[count * 3 + 1] = spectrum[i];
		count++;
	}
	points[2] = count;
	return points;
}

export const playerTrack: VectorTrack = {
	name: "qBands",
	width: 3,
	count: PLAYER_BANDS,
	sample: playerPoints,
};

export const playerTrace = layerShader({
	body: `
uniform vec3 qBands[${PLAYER_BANDS}];
float ramp(float t){return t*t*t*(4.-3.*t);}
float curve(float x,float center){
 int count=int(qBands[0].z);
 if(count==0)return 0.;
 vec2 a=qBands[0].xy;
 for(int i=1;i<count;i++){
   vec2 b=qBands[i].xy;
   if(x<b.x){
    float span=b.x-a.x;
    float t=(center-a.x)/span;
    // Recover the integer bin interval before normalizing a short ramp.
    float bins=${PLAYER_BANDS - 1}.;
    float u=clamp((center-a.x)*bins/round(span*bins),0.,1.);
    float slope=(a.x<.01||b.x>.99||span<.05)
     ?u*u*(3.-2.*u)
     :(b.y>a.y?ramp(t):1.-ramp(1.-t));
    return .2*mix(a.y,b.y,slope);
   }
   a=b;
 }
 return .2*a.y;
}
void main(){
 float h=abs(vUv.y-.5);
 float stepX=1./185.;
 float center=(floor(vUv.x/stepX)+.5)*stepX;
 float y=curve(vUv.x,center);
 float col=smoothstep(h-.002,h-.001,y)*(1.-smoothstep(stepX*.125,stepX*.25,abs(vUv.x-center)));
 float dotX=(floor(vUv.x/.005)+.5)*.005;
 float dotY=curve(1.-vUv.x,(floor((1.-vUv.x)/.005)+.5)*.005);
 pixel=vec4(.75*(length(vec2(dotX-vUv.x,dotY-h))<=.002?1.:col));
}`,
});
