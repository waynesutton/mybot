#version 300 es
precision highp float;
#include <parts>
uniform vec3 uCam,uPaint,uLine;
uniform vec2 uFeatures;
uniform vec4 uMotion,uLeft,uRight,uMood;
uniform float uDim,uMask;
in vec3 vPos,vNormal,vWorld;
flat in int part;
out vec4 color;

float band(float x,float width) {
  float aa=max(.0005,fwidth(x)*.65);
  return 1.-smoothstep(width-aa,width+aa,abs(x));
}
void main() {
  if(uMask>.5) { color=part==0 ? vec4(1,0,0,1) : vec4(0,1,0,1); return; }
  vec3 p=vPos, n=normalize(vNormal), v=normalize(uCam-vWorld);
  vec3 r=reflect(-v,n);
  float edge=pow(1.-clamp(dot(n,v),0.,1.),3.);
  float key=max(0.,dot(n,normalize(vec3(-.65,.85,.56))));
  float fill=max(0.,dot(n,normalize(vec3(.68,.25,.55))));
  vec3 c=vec3(.031,.037,.046)+.064*key+.035*fill+.13*edge;
  vec3 region=partTrim;
  if(part==0) {
    region=partHead;
    // A curved strip follows the chin and climbs behind each temple.
    float seam=p.y+.438-.57*p.x*p.x-.61*(1.-smoothstep(-.12,.395,p.z));
    float glass=smoothstep(-.016,.004,seam);
    float windowL=band(r.x+.74-.16*r.y,.049)*smoothstep(.13,.67,r.y)*smoothstep(-.32,.18,r.z);
    float windowR=band(r.x-.83+.05*r.y,.021)*smoothstep(.24,.57,r.y)*smoothstep(-.23,.12,r.z);
    float sky=smoothstep(.41,.97,r.y);
    vec3 reflection=vec3(.014,.021,.031)+vec3(.21,.24,.28)*sky+.23*edge
      +vec3(.54,.62,.72)*(windowL+.78*windowR)+.065*fill*fill;
    c=mix(c,reflection,glass);
    c=mix(c,uLine,band(seam,.009))+.12*uLine*exp(-abs(seam)*47.);
    vec2 q=p.xy-vec2(.047,.035)*uMotion.xy;
    vec4 eye=q.x<0. ? uRight : uLeft;
    float h=max(.003,.058*(1.-eye.x)*(1.-.65*eye.y)+.022*eye.z);
    float eyes=band(length(vec2(abs(q.x)-.174,max(0.,abs(q.y-.048)-h))),.025);
    float smile=.5*(uMood.x+uMood.y);
    vec2 m=vec2(max(0.,abs(p.x)-.081),p.y+.213-(.95+3.*smile)*p.x*p.x);
    float mouth=band(length(m),.011+.057*clamp(uMotion.w,0.,1.));
    vec2 lit=uFeatures*vec2(eyes,mouth)*step(.26,p.z);
    c=mix(c,vec3(.84,.96,1.),max(lit.x,lit.y));
    region=mix(mix(region,partEyes,lit.x),partMouth,lit.y);
  } else if(part>=3) {
    float cut=part==3 ? min(-p.y-1.153+.047*p.x*p.x,.773-abs(p.x)-.11*(p.y+1.28))
                      : abs(p.x)-.82;
    float shell=smoothstep(.0,.014,cut);
    float ao=smoothstep(0.,.095,cut);
    vec3 coat=uPaint*(.45+.41*key+.31*fill+.10*n.y)*(.77+.23*ao)
      +vec3(.15)*pow(key,16.)+.16*edge;
    if(part==4) coat*=1.-.63*band(p.y+1.986,.005);
    c=mix(c,coat,shell);
    region=mix(region,partBody,shell);
  }
  color=vec4(partTint(c*uDim,region),1.);
}
