// Metal, pearl and cut stones for person-earrings.ts, lit by the same studio as the hair.
import { NOISE } from "./person-real-shaders";

export const EARRING_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aM;
uniform mat4 uVP; uniform mat4 uM; uniform vec3 uUp; uniform vec3 uShift; uniform vec3 uLobe; uniform float uSide;
out vec3 vP; out vec3 vN; flat out float vMetal;
void main(){
  vec3 p=aP, n=aN;
  // Turn the face of the earring towards the front, the way a lobe sits.
  float c=.80, s=.60;
  p=vec3(p.x*c-p.z*s,p.y,p.x*s+p.z*c); n=vec3(n.x*c-n.z*s,n.y,n.x*s+n.z*c);
  // Keep the turned edge clear of the cheek.
  p.x+=.0016;
  p.x*=uSide; n.x*=uSide; p=uLobe+p;
  // Hanging parts keep to the vertical as the head tilts, and lag a quick turn.
  float drop=max(0.,uLobe.y-p.y);
  vec3 lean=(vec3(0.,1.,0.)-uUp)*.85+uShift*9.;
  p+=aM.y*drop*vec3(uSide*max(uSide*lean.x,-.05),0.,lean.z);
  vP=p; vN=n; vMetal=aM.x; gl_Position=uVP*uM*vec4(p,1.);
}`;

export const EARRING_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; flat in float vMetal; uniform vec3 uCam; out vec4 o;
${NOISE}
// A small photo studio to reflect: two softboxes over a dark floor.
vec3 room(vec3 r){
  float up=dot(r,uUp), box=smoothstep(.45,.62,dot(r,L0))+.55*smoothstep(.62,.80,dot(r,L1));
  float strip=smoothstep(.10,.02,abs(up-.42))*smoothstep(-.3,.5,r.z);
  return mix(vec3(.05,.042,.038),vec3(.42,.44,.48),smoothstep(-.5,.7,up))+vec3(2.2,2.14,2.05)*box+.75*strip;
}
void main(){
  vec3 V=normalize(uCam-vP), N=normalize(vN); if(dot(N,V)<0.) N=-N;
  float stone=step(1.5,vMetal), pearl=step(.5,vMetal)*(1.-stone);
  // Cut stones are flat facets. Metal and pearl stay smooth.
  vec3 flat_=normalize(cross(dFdx(vP),dFdy(vP))); if(dot(flat_,V)<0.) flat_=-flat_;
  N=normalize(mix(N,flat_,stone*.85));
  float nv=clamp(dot(N,V),0.,1.), fresnel=pow(1.-nv,5.);
  vec3 gold=vec3(.95,.62,.23), gem=vMetal>2.5 ? vec3(.52,.58,.64) : vec3(.20,.004,.014);
  vec3 R=reflect(-V,N), glow=room(R);
  vec3 metal=(gold+(1.-gold)*fresnel)*glow*(.62+.38*smoothstep(-.6,.5,N.y));
  float lit=0.; vec3 Ls[3]=vec3[3](L0,L1,L2);
  for(int i=0;i<3;i++) lit+=(i==0?1.:.35)*max(dot(N,Ls[i]),0.);
  vec3 nacre=vec3(.86,.80,.74)*(.22+.62*lit)+glow*(.05+.5*fresnel)+vec3(.05,.02,.05)*(1.-nv);
  // Light also comes back out of a stone from its far side.
  vec3 inside=room(refract(-V,-N,.72)+vec3(0.,.3,0.));
  vec3 jewel=gem*(.05+.30*lit+.62*inside*(.2+.8*nv))+glow*(.05+.95*fresnel);
  vec3 col=mix(mix(metal,nacre,pearl),jewel,stone)*mix(.72,1.,uStudio.x), pigment=mix(mix(gold,vec3(.86,.80,.74),pearl),gem,stone);
  col=aces(col);
  vec3 seen=inspectLayer(vP.x,fxA(pow(max(col,vec3(0.)),vec3(1./2.2))),N,pigment,1.,glow);
  o=vec4(partTint(seen,partTrim),1.);
}`;
