// RGBA8 passes IEEE-754 bytes through the existing texture stream without quantization.
export const surfaceCoordinates = `uniform sampler2D surface;
float unpackCoord(ivec2 p){
 uvec4 data=uvec4(round(texelFetch(surface,p,0)*255.));
 return uintBitsToFloat(data.x|(data.y<<8u)|(data.z<<16u)|(data.w<<24u));
}`;
