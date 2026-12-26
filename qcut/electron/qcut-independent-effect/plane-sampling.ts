export function imagePlanes({ count }: { count: 1 | 2 }) {
	return `
uniform vec3 planes[${count * 3}];
vec4 projectedImage(sampler2D art,int start) {
 vec3 pixelPos=vec3(2.*vUv-1.,1.);
 float depth=dot(pixelPos,planes[start+2]);
 if(depth<=0.)return vec4(0.);
 vec2 pos=vec2(dot(pixelPos,planes[start]),dot(pixelPos,planes[start+1]))/depth;
 if(any(greaterThan(abs(pos),vec2(1.))))return vec4(0.);
 return texture(art,vec2(.5)+pos*vec2(.5,-.5));
}
`;
}
