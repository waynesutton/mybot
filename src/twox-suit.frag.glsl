#version 300 es
precision highp float;
#include <parts>
#include <cloth>
in vec3 vPos, vRest, vWorld, vNormal;
in float vRow;
out vec4 color;

// Rounded ribs with dark gaps. Fade to their average when they get smaller than a pixel.
float ribs(float phase) {
  float keep=1.-smoothstep(1.1,2.9,fwidth(phase));
  float wave=.5+.5*cos(phase);
  return mix(.80,.42+.62*sqrt(max(wave,0.))+.12*sin(phase),keep);
}
void main() {
  float alpha=1.-smoothstep(1.3,1.92,-vPos.y);
  if(uLevel.w>.5) { color=vec4(0.,alpha,0.,alpha); return; }
  vec3 n=normalize(vNormal), rest=normalize(vRest), v=normalize(uCam-vWorld), p=vPos;
  float ra=max(.0008,.7*fwidth(vRow));
  float collar=smoothstep(-.802-ra,-.802+ra,vRow), joint=smoothstep(-.514-ra,-.514+ra,vRow);

  // Ribs run down the collar and meet in a chevron at each side.
  float around=abs(abs(atan(p.x,p.z+.06))-1.5707963);
  float rib=ribs(66.*(around+.85*exp(-sq(around/.42))*(vRow+.80)));
  float yarn=knit(p,rest,.0125);

  // Ribbed ovals over both shoulders.
  vec2 q=vec2(p.z+.10,p.y+1.18)/vec2(.37,.34);
  float oval=(length(q)-1.)*.34;
  float pad=cover(oval,max(.001,.7*fwidth(oval)))*smoothstep(.40,.46,abs(p.x));
  float texture=mix(mix(yarn,ribs(p.y*224.)*1.06,pad),rib*1.05,collar);

  float ao=1.;
  ao-=.30*exp(-sq((vRow+.806)/.006))+.16*exp(-max(0.,-.802-vRow)/.03)*(1.-collar);
  // The head shades the collar, most of all under the chin.
  float under=max(0.,-.525-vRow);
  ao-=(.40+.26*smoothstep(-.2,.7,rest.z))*exp(-under/.13)*step(vRow,-.514);
  ao-=.13*smoothstep(.5,1.,abs(p.x))*smoothstep(-1.35,-1.75,p.y)*smoothstep(.2,.8,abs(rest.x));

  vec3 c=cloth(uSuit*texture,n,v,max(ao,.08));
  c=mix(c,cloth(vec3(.012)*(.7+.3*cos(vRow*300.)),n,v,.5),joint);
  vec3 part=mix(partBody,partTrim,collar);
  color=vec4(partTint(finish(c),part)*alpha,alpha);
}
