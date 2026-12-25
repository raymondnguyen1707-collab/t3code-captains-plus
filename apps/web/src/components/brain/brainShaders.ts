const NOISE = `
vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x,289.0);}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+2.0*C.xxx;vec3 x3=x0-0.5;
  i=mod(i,289.0);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  vec4 j=p-49.0*floor(p/49.0);
  vec4 x_=floor(j/7.0);vec4 y_=floor(j-7.0*x_);
  vec4 x=(x_*2.0+0.5)/7.0-1.0;vec4 y=(y_*2.0+0.5)/7.0-1.0;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;vec4 s1=floor(b1)*2.0+1.0;vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 g0=vec3(a0.xy,h.x);vec3 g1=vec3(a0.zw,h.y);vec3 g2=vec3(a1.xy,h.z);vec3 g3=vec3(a1.zw,h.w);
  vec4 n=1.79284291400159-0.85373472095314*vec4(dot(g0,g0),dot(g1,g1),dot(g2,g2),dot(g3,g3));
  g0*=n.x;g1*=n.y;g2*=n.z;g3*=n.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);m=m*m;
  return 42.0*dot(m*m,vec4(dot(g0,x0),dot(g1,x1),dot(g2,x2),dot(g3,x3)));
}`;

/** Waves run outward from the core while the assistant hears or speaks. */
const WAVE = `
uniform float uTime;uniform float uWave;uniform float uIntro;uniform vec3 uCore;
float wave(vec3 at){
  float far=distance(at,uCore);
  float ring=fract(far/46.0-uTime*0.55);
  return uWave*smoothstep(0.72,1.0,ring)*exp(-far/90.0);
}
vec3 arrive(vec3 at){return uCore+(at-uCore)*mix(2.6,1.0,uIntro);}`;

export const NODE_VERTEX = `
attribute float aSize;attribute float aState;attribute float aSeed;
uniform float uScale;uniform float uDim;
varying vec3 vColor;varying float vGlow;varying float vAlpha;
${WAVE}
void main(){
  float w=wave(position);
  vec4 view=modelViewMatrix*vec4(arrive(position),1.0);
  float lit=step(2.5,aState);
  float chosen=step(3.5,aState);
  float beat=0.5+0.5*sin(uTime*(lit>0.5?4.0:1.1)+aSeed*6.283);
  float size=aSize*(1.0+0.12*beat+0.8*w+lit*(0.55+0.35*beat)+chosen*0.8);
  gl_PointSize=aState<0.5?0.0:clamp(size*uScale/-view.z,1.5,150.0);
  gl_Position=projectionMatrix*view;
  vColor=mix(color,vec3(1.0),0.12+0.25*w+0.35*chosen);
  vGlow=0.34+0.2*beat+0.8*w+lit*0.9;
  float shown=aState<1.5?0.13:mix(uDim,1.0,lit);
  // Notes at the back fade, so the front reads first.
  float front=smoothstep(-330.0,-95.0,view.z);
  vAlpha=shown*mix(0.3,1.0,max(front,lit))*uIntro;
}`;
export const NODE_FRAGMENT = `
varying vec3 vColor;varying float vGlow;varying float vAlpha;
void main(){
  float r=length(gl_PointCoord-0.5)*2.0;
  if(r>1.0)discard;
  float core=smoothstep(0.42,0.3,r);
  float halo=pow(1.0-r,2.6)*vGlow;
  gl_FragColor=vec4(vColor*(core+halo),(core*0.85+halo*0.6)*vAlpha);
}`;

export const LINK_VERTEX = `
attribute float aState;attribute float aAlong;attribute float aSeed;
uniform float uDim;
varying vec3 vColor;varying float vAlpha;varying float vAlong;varying float vSeed;varying float vLit;
${WAVE}
void main(){
  vec4 view=modelViewMatrix*vec4(arrive(position),1.0);
  gl_Position=projectionMatrix*view;
  float front=smoothstep(-330.0,-95.0,view.z);
  vLit=step(2.5,aState);
  vColor=color;vAlong=aAlong;vSeed=aSeed;
  vAlpha=aState<0.5?0.0:(aState<1.5?0.012:mix((0.075+0.5*wave(position))*uDim,0.6,vLit))*mix(0.3,1.0,max(front,vLit))*uIntro;
}`;
/** A spark runs along a link now and then, and along every link of the open note. */
export const LINK_FRAGMENT = `
uniform float uTime;
varying vec3 vColor;varying float vAlpha;varying float vAlong;varying float vSeed;varying float vLit;
void main(){
  float speed=0.16+0.2*fract(vSeed*7.3);
  float head=fract(uTime*speed+vSeed)*(vLit>0.5?1.2:5.0)-0.1;
  float spark=smoothstep(0.07,0.0,abs(vAlong-head));
  gl_FragColor=vec4(mix(vColor,vec3(1.0),spark*0.7),vAlpha*(1.0+spark*(vLit>0.5?1.6:7.0)));
}`;

export const CORE_VERTEX = `
uniform float uTime;uniform float uPower;uniform float uFlow;
varying vec3 vNormal2;varying vec3 vView;varying float vNoise;
${NOISE}
void main(){
  float slow=snoise(normal*1.5+vec3(0.0,uTime*0.35*uFlow,0.0));
  float fast=snoise(normal*2.9+vec3(uTime*0.9*uFlow));
  vNoise=slow*0.65+fast*0.35;
  vec3 at=position*(1.0+slow*(0.06+0.16*uPower)+fast*(0.02+0.1*uPower));
  vec4 view=modelViewMatrix*vec4(at,1.0);
  vNormal2=normalize(normalMatrix*normal);vView=normalize(-view.xyz);
  gl_Position=projectionMatrix*view;
}`;
export const CORE_FRAGMENT = `
uniform vec3 uInner;uniform vec3 uOuter;uniform float uPower;uniform float uTime;uniform float uAlpha;
varying vec3 vNormal2;varying vec3 vView;varying float vNoise;
void main(){
  float edge=pow(1.0-max(dot(vNormal2,vView),0.0),2.1);
  float veins=smoothstep(0.12,0.0,abs(fract(vNoise*2.6+uTime*0.12)-0.5)-0.02);
  vec3 tint=mix(uInner,uOuter,smoothstep(-0.5,0.7,vNoise));
  vec3 light=tint*(0.13+edge*1.15)+mix(uOuter,vec3(1.0),0.35)*veins*(0.22+0.4*uPower)+uOuter*pow(edge,4.0)*0.35;
  gl_FragColor=vec4(light,(0.25+edge*0.5+veins*0.2)*uAlpha);
}`;
export const HALO_FRAGMENT = `
uniform vec3 uOuter;uniform float uPower;uniform float uAlpha;
varying vec2 vUv;
void main(){
  float r=length(vUv-0.5)*2.0;
  float glow=pow(max(1.0-r,0.0),2.6)*(0.5+0.8*uPower);
  gl_FragColor=vec4(uOuter*glow,glow*uAlpha);
}`;
export const HALO_VERTEX = `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*(modelViewMatrix*vec4(0.0,0.0,0.0,1.0)+vec4(position.xy,0.0,0.0));}`;
