import { layerShader, type LayerGraph } from "./layer-composition.js";

const portraitLayouts = [
	[0.563, 0.2, 0.803, 491 / 563, 493 / 563, 0.94],
	[0.75, 0.119, 0.876, 658 / 750, 665 / 750, 1.04],
	[1, 0.119, 0.876, 0.86, 0.86, 1],
];
const landscapeLayouts = [
	[1, 0.092, 0.894, 0.096, 0.1, 0.98],
	[1000 / 749, 0.147, 0.88, 69 / 749, 66 / 749, 1.11],
	[1000 / 563, 0.103, 0.895, 50 / 563, 49 / 563, 1.28],
];

export function focusLabels({
	width,
	height,
}: {
	width: number;
	height: number;
}) {
	const aspect = width / height;
	const rotated = aspect < 1;
	const layouts = rotated ? portraitLayouts : landscapeLayouts;
	const index = Number(aspect >= layouts[1][0]);
	const a = layouts[index];
	const b = layouts[index + 1];
	const t = Math.min(1, Math.max(0, (aspect - a[0]) / (b[0] - a[0])));
	const [, lx, rx, ly, ry, scale] = a.map((v, i) => v + (b[i] - v) * t);
	return {
		anchors: rotated ? [ly, lx, ry, rx] : [lx, 1 - ly, rx, 1 - ry],
		unit: (Math.min(width, height) * scale) / 1000,
		rotated: Number(rotated),
	};
}

const stamp = layerShader({
	body: `
uniform sampler2D frame, leftIcon, rightIcon, digits;
uniform vec4 anchors;
uniform vec2 screen;
uniform float unit, opacity;
uniform int rotated;

vec2 localPoint(vec2 pivot) {
 vec2 offset=(vUv-pivot)*screen/unit;
 return rotated==1 ? vec2(offset.y,-offset.x) : offset;
}

vec4 overlay(vec4 base,vec4 stamp) {
 vec4 top=stamp*opacity;
 return roundEven(clamp(top+base*(1.-top.a),0.,1.)*255.)/255.;
}

vec4 label(vec4 base,sampler2D icon,vec2 point) {
 if (any(lessThan(point,vec2(0.))) || any(greaterThanEqual(point,vec2(1.)))) return base;
 return overlay(base,texture(icon,vec2(point.x,1.-point.y)));
}

int glyph(int index,int elapsed) {
 int seconds=elapsed/30;
 if(index==0) return seconds/60;
 if(index==2) return seconds/10%6;
 if(index==3) return seconds%10;
 if(index==5) return elapsed%30/10;
 if(index==6) return elapsed%10;
 return 10;
}

void main() {
 vec4 color=texture(frame,vUv);
 float anchorY=rotated==1?0.:1.;
 vec2 left=localPoint(anchors.xy);
 vec2 right=localPoint(anchors.zw);
 color=label(color,leftIcon,left/vec2(245.,144.)+vec2(0.,anchorY));
 color=label(color,rightIcon,right/vec2(320.,153.)+vec2(1.,anchorY));
 vec2 box=(right-vec2(-270.9,rotated==1?39.2:-111.8))/(vec2(59.,53.)*1.25);
 box.y=.5-box.y;
 if(box.y>=0.&&box.y<1.&&box.x>=0.&&box.x<4.){
    int slot=int(box.x*2.);
    for(int i=max(0,slot-1);i<=min(6,slot);++i){
       int digit=glyph(i,int(qClock.w));
       vec2 uv=(vec2(digit%6,digit/6)+box-vec2(float(i)*.5,0.))/vec2(6.,2.);
       color=overlay(color,texture(digits,uv));
    }
 }
 pixel=color;
}
`,
});

export function focusStamp({
	graph,
	layer,
	width,
	height,
	opacity,
}: {
	graph: LayerGraph;
	layer: number;
	width: number;
	height: number;
	opacity: number;
}) {
	if (opacity === 0) return layer;
	return graph.stage({
		source: stamp,
		inputs: { frame: layer, leftIcon: -2, rightIcon: -3, digits: -4 },
		uniforms: {
			screen: [width, height],
			opacity,
			...focusLabels({ width, height }),
		},
	});
}
