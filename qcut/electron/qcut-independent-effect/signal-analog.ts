// Interpolate the scaled and raw coordinates independently. A one-ULP difference
// when reconstructing the snow grid changes the seed of an entire line.
export const analogVertex = `#version 410 core
uniform vec2 frameSize;
out vec2 vUv;
out vec2 analogGrid;
void main(){
 vUv=vec2(1-(gl_VertexID & 1),gl_VertexID >> 1);
 float scale=max(frameSize.x,frameSize.y)/1280.0;
 analogGrid=vUv*scale;
 if(frameSize.x>=frameSize.y) analogGrid.y=vUv.y*frameSize.y/(frameSize.y/scale);
 else analogGrid.x=vUv.x*frameSize.x/(frameSize.x/scale);
 gl_Position=vec4(2.0*vUv-1.0,0.0,1.0);
}
`;
export const analogShader = `#version 410 core
uniform float progress;
uniform sampler2D source;
in vec2 vUv;
in vec2 analogGrid;
uniform vec2 frameSize;
out vec4 pixel;
vec3 scramble(vec3 v){
 return mod(v*(34.0*v+1.0),289.0);
}
float simplex(vec2 sampleAt){
 const float skew=.366025403784439;
 const float unskew=.211324865405187;
 vec2 cell=floor(sampleAt+dot(sampleAt,vec2(skew)));
 vec2 origin=sampleAt-cell+dot(cell,vec2(unskew));
 vec2 side=origin.x>origin.y?vec2(1,0):vec2(0,1);
 vec3 x=origin.x+vec3(0,unskew-side.x,-.577350269189626);
 vec3 y=origin.y+vec3(0,unskew-side.y,-.577350269189626);
 cell=mod(cell,289.0);
 vec3 index=scramble(scramble(cell.y+vec3(0,side.y,1))+cell.x+vec3(0,side.x,1));
 vec3 slope=2.0*fract(index*(1.0/41.0))-1.0;
 vec3 gx=slope-floor(slope+.5);
 vec3 gy=abs(slope)-.5;
 vec3 weight=max(vec3(0),.5-(x*x+y*y));
 weight*=weight;
 vec3 gain=1.792842914-.853734721*(gx*gx+gy*gy);
 return dot(weight*weight*gain,gx*x+gy*y);
}
float ramp(float t){
 float v=max(0.0,mod(t,10.0)*2.0-19.0);
 return v*v*v;
}
void main(){
 float t=progress;
 float jitter=130.0*simplex(vec2(50.0*sin(t)));
 float drift=min(1.0,130.0*abs(simplex(vec2(t/20.0,0))));
 float scroll=ramp(t), color=ramp(t-3.0), jump=ramp(t-7.0);
 float repeat=t+100.0;
 float shock=step(2.92,mod(repeat,3.0))*abs(sin(39.269908905*repeat))*40.0;
 float scale=1.0+shock*(drift+.3)+50.0*(scroll+jump)*jitter;
 float slip=-26.0*simplex(vec2((vUv.y-t)*3.0,0));
 float dx=slip*slip*slip*scale*scale+simplex(vec2((vUv.y-t)*50.0,0))*130.0*(50.0*color*jitter)*.001;
 vec2 uv=fract(vUv+vec2(dx,-50.0*t*jump*jitter));
 float gap=step(4.0,mod(t,5.0))*abs(sin(3.14159265*t))*.25*drift+5.0*color*jitter;
 vec2 chroma=vec2(.837289095,.54676044)*gap;
 vec3 rgb=vec3(texture(source,uv+chroma).r,texture(source,uv).g,texture(source,uv-chroma).b);
 vec2 lines=vec2(sin(vUv.y*800.0),cos(vUv.y*800.0));
 vec2 grid=floor(frameSize*vUv/((analogGrid*4.0)/vUv));
 float snow=fract(sin(dot(grid*t,vec2(1.389,30.28)))*753.39032);
 float strength=.2*drift+(scroll+5.0*color+10.0*jump)*jitter;
 pixel=vec4(rgb*(1.0+.2*lines.xyx)+snow*strength,texture(source,vUv).a);
}
`;
