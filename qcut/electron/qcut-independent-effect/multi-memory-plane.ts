// The template first crops each input into an RGBA8 canvas. Rebuild just the
// four texels touched by a projection, including the intermediate rounding.
export const memoryPlane = `
vec4 plane(sampler2D source,vec2 p) {
 vec2 xy=(p+.5)*canvas-.5;
 vec2 f=roundEven(fract(xy)*256.)/256.,base=floor(xy)+.5;
 vec2 uv=.5+(base/canvas-.5)*trim,stepUV=trim/canvas;
 vec4 a=roundEven(texture(source,uv)*255.);
 vec4 b=roundEven(texture(source,uv+vec2(stepUV.x,0.))*255.);
 vec4 c=roundEven(texture(source,uv+vec2(0.,stepUV.y))*255.);
 vec4 d=roundEven(texture(source,uv+stepUV)*255.);
 return mix(mix(a,b,f.x),mix(c,d,f.x),f.y)/255.;
}
`;
