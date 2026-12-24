#version 300 es
precision highp float;
#include <parts>
#include <cloth>
uniform vec4 uSweep; // loading sweep, its angle, unused, unused
uniform vec3 uEyeAt;
in vec3 vObj, vRest, vWorld, vNormal, vEgg;
out vec4 color;

void main() {
  if(uLevel.w>.5) { color=vec4(1.,0.,0.,1.); return; }
  vec3 n=normalize(vNormal), rest=normalize(vRest), v=normalize(uCam-vWorld), p=vObj;
  float side=smoothstep(.12,.2,abs(p.x));

  // The face panel meets the shell along a line from the crown to the chin.
  float seam=p.z-(.17-.2*p.y+.13*sq(max(0.,-.05-p.y)));
  float sa=max(.0008,.7*fwidth(seam));
  float panel=smoothstep(-sa,sa,seam);

  // Ear disc: an upright oval that leans back at the top.
  vec2 e=vec2(p.z-.011,p.y+.003);
  e=vec2(e.x*.995+e.y*.105,e.y*.995-e.x*.105);
  vec2 g=e/vec2(.253,.322);
  float k=length(g), d=k*(k-1.)/max(1e-4,length(g/vec2(.253,.322)));
  float da=max(.0008,.7*fwidth(d));
  float disc=cover(d,da)*side;
  panel*=1.-disc;

  float ao=1.;
  ao-=.62*smoothstep(-.55,-.95,rest.y);                         // underside, over the collar
  ao-=.5*cover(abs(seam)-.0035,sa)*(1.-disc);                   // panel seam
  ao-=.42*exp(-sq((abs(d)-.0165)/.0055))*side;                  // the groove holding the ring
  float back=p.z+.08-.27*(p.y+.316);
  ao-=.5*cover(abs(back)-.002,max(.0008,.7*fwidth(back)))*step(d,.6)*smoothstep(.01,.02,d)*step(p.y,-.2)*side;
  // Fabric gathers where each lens is set into the face.
  float eye=length(vec2(abs(p.x)-uEyeAt.x,p.y-uEyeAt.y));
  float socket=exp(-max(0.,eye-.066)/.022)*step(0.,p.z);
  ao-=.45*socket;

  float pitch=mix(.0125,.0105,panel);
  vec3 wool=mix(mix(uShell,uShell*.80,disc),uFront,panel)*knit(p,rest,pitch);
  vec3 c=cloth(wool,n,v,max(ao,.06));
  float shine=panel*uGlass;
  if(shine>0.) c=mix(c,gloss(normalize(mix(vEgg,n,.12)),v)*mix(1.,.55,socket),shine);

  // The ring is the bot's voice, so its light also falls on the cloth beside it.
  vec3 light=ringLight();
  float turn=atan(e.y,e.x);
  float sweep=mix(1.,.16+1.5*exp(-mod(uSweep.y-turn,6.2831853)*.9),uSweep.x);
  float level=uLevel.x*sweep, band=cover(abs(d)-.0088,da)*side;
  float spill=.20*exp(-abs(d)/.022)+(.05+.34*uLevel.y)*exp(-max(d,0.)/.11)*step(0.,d);
  c+=light*level*spill*side*(.12+wool*1.4);
  c=mix(c,light*(.10+1.25*level),band);

  vec3 part=mix(mix(partHead,partTrim,panel),partMouth,band);
  color=vec4(partTint(finish(c),part),1.);
}
