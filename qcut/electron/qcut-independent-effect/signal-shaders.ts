const raster = `#version 410 core
uniform sampler2D source;
uniform float progress;
in vec2 vUv;
out vec4 pixel;
`;
const noise = `
float grain(vec2 uv){
 return fract(sin(dot(uv,vec2(12.9898,78.233)))*43758.5453);
}
`;
export const neonLines =
	raster +
	noise +
	`
void main(){
 vec2 uv=vUv;
 if(fract(progress)<0.15){
  float tick=floor(progress*30.0)/30.0;
  float a=grain(vec2(tick));
  float b=grain(vec2(a));
  if(uv.y>b && uv.y<b+.01) uv.x-=.325*b;
  else if(uv.y>a && uv.y<a+.01)uv.x-=.2*a;
 }
 pixel=texture(source,uv);
}
`;
export const copyNeon =
	raster +
	`
uniform sampler2D outsideImageTexture;
void main(){
 pixel=vec4(texture(outsideImageTexture,vUv).rgb,texture(source,vUv).a);
}
`;
export const edgeBlur =
	raster +
	`
uniform vec2 inputSize;
uniform vec2 u_scale;
void main(){
 vec2 stepSize=u_scale/inputSize;
 vec4 result=texture(source,vUv);
 float total=1.0;
 for(int tap=1;tap<=8;++tap){
  float weight=exp(-float(tap)/224.0);
  vec2 offset=float(tap)*stepSize;
  result+=weight*texture(source,vUv+offset);
  result+=weight*texture(source,vUv-offset);
  total+=weight*2.0;
 }
 pixel=result/total;
}
`;
export const edgeLines =
	raster +
	`
uniform sampler2D outsideImageTexture;
uniform float speed;
uniform vec2 slope;
float line(float time,float row){
 return fract(sin(dot(vec2(time,row),vec2(12.9898,4.1414)))*43758.5453);
}
void main(){
 vec4 original=texture(source,vUv);
 vec3 luma=vec3(.299,.587,.114);
 float contrast=dot(original.rgb,luma)-dot(texture(outsideImageTexture,vUv).rgb,luma);
 float mask=round(clamp(contrast*7.6,0.0,1.0)*255.0)/255.0;
 float phase=fract(progress*.5*(.5+speed*1.5));
 float strength=.8*phase;
 float tick=floor(phase*(.2*phase)*6.0*24.0);
 float seed=tick+strength;
 vec2 sampleAt=vUv;
 for(int k=0;k<=8;++k){
  float j=float(k);
  if(j>strength*10.0)break;
  float start=line(seed,2345.0+j);
  float end=fract(start+line(seed,9035.0+j)*.25);
  if(vUv.y>=start && vUv.y<=end){
   float shift=(line(seed,9625.0+j)*strength-strength*.5)*.1;
   sampleAt=fract(vUv+shift*slope);
  }
 }
 vec2 offset=vec2(line(seed,3545.0),line(tick,7205.0));
 vec2 delta=(offset-.5)*strength/30.0;
 vec3 shifted=texture(source,sampleAt).rgb;
 vec3 tint=texture(source,vUv+delta).rgb;
 float selector=line(seed,9545.0);
 int channel=selector<.33?0:selector<.66?1:2;
 shifted[channel]=tint[channel];
 pixel=vec4(mix(original.rgb,shifted,mask),original.a);
}
`;
const bands = `
vec2 remapBands(vec2 uv){
 if(progress>=2.0)return uv;
 float p=progress*.5;
 float wave=sin(p*3.14159265);
 float delta=p<=.01?0.0:p<.35?pow(p,2.0)/pow(.35,2.0):(1.0-p)/.65;
 float sway=p<.35?(p<=.01?0.0:pow(p,3.0)/pow(.35,3.0)):pow(1.0-p,2.0)/pow(.65,2.0);
 float first=.2-.15*sway;
 float a=.4+.15*sway;
 vec2 pair=vec2(.6,.65)+vec2(-.2,.2)*sway;
 if(p>=.35){
  float hold=pow(.4,2.0)/pow(.65,2.0);
  float drop=pow(.2,2.0)/pow(.65,2.0);
  pair=vec2(.4,.85)+vec2(.35,.2)*(1.0-max(hold,sway));
  pair-=vec2(.35,.55)*(hold-clamp(sway,drop,hold));
  pair+=vec2(.65,.6)*max(0.0,drop-sway);
 }
 float low=min(a,pair.x);
 float mid=max(a,pair.x);
 float center=uv.y<first?.35:uv.y<low?1.0:uv.y<mid?.35+.35*wave:uv.y<pair.y?.9-.4*delta:.5+.3*wave;
 float scale=uv.y>=mid&&uv.y<pair.y?fma(-.3,wave,1.0):fma(-.2,delta,1.0);
 return vec2(center+(uv.x-center)*scale,uv.y);
}
`;
export function spectrumShader({ split }: { split: boolean }) {
	return (
		raster +
		noise +
		(split ? bands : "") +
		`
uniform float rate;
uniform float amplitude;
uniform float chroma;
uniform float levels;
const int count=${split ? 6 : 10};
float strip(float pos,float bands){
 return floor(pos*bands)/bands;
}
void main(){
 vec2 uv=${split ? "remapBands(vUv)" : "vUv"};
 float alpha=texture(source,vUv).a;
 ${split ? "if(progress<=1.0){pixel=vec4(texture(source,uv).rgb,alpha);return;}" : ""}
 float t=mod(progress,32.0);
 float seed=grain(vec2(strip(t,rate)));
 float bands=10.0*clamp((1.0-amplitude)*.7+seed,0.0,1.0);
 float span=grain(vec2(strip(uv.x,bands),t)) + (.5-.5*amplitude);
 float steps=levels*(1.0-min(.9999999,span));
 float noiseY=grain(vec2(strip(uv.y,steps),t));
 float noiseX=grain(vec2(strip(uv.y,bands),t));
 float shift=.05*noiseY*amplitude*(seed>.5?1.0:-1.0);
 shift+=.5*grain(uv+t)*shift;
 uv.y+=.1*(.9-min(1.0,noiseX+.8))*amplitude;
 vec3 sum=vec3(0),total=vec3(0);
 for(int i=0;i<count;++i){
  float tap=float(i)*(1.0/float(count));
  float pos=tap*3.0-1.5;
  vec3 w=clamp(vec3(-pos,1.0-abs(pos),pos),0.0,1.0);
  uv.x=clamp(uv.x+shift*chroma*tap,0.0,1.0);
  sum+=texture(source,uv).rgb*w;
  total+=w;
 }
 pixel=vec4(sum/total,alpha);
}
`
	);
}
