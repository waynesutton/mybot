#version 300 es
precision highp float;
#include <parts>
#include <cloth>
uniform vec2 uEye;
uniform vec4 uLid;  // open, smile, half moon, squint
uniform vec4 uBrow; // brow, droop, slant, raised lower lid
uniform vec2 uGaze;
in vec3 vObj, vLens, vWorld, vNormal, vFlat, vView;
out vec4 color;

void main() {
  if(uLevel.w>.5) { color=vec4(1.,0.,0.,1.); return; }
  vec2 p=vLens.xy;
  float r=length(p), side=uEye.x, aa=max(.004,.7*fwidth(r));
  vec3 n=normalize(vNormal), v=normalize(uCam-vWorld);

  // Black bezel, then a glass dome over a recessed lens.
  vec3 c=vec3(.011)+vec3(.9,.95,1.)*studio(reflect(-v,n))*(.05+.35*pow(1.-clamp(dot(n,v),0.,1.),3.));
  c+=.05*cover(abs(r-.90)-.025,aa)*max(0.,dot(n,normalize(vec3(-.5,.8,.4))));
  float lens=cover(r-.755,aa);
  // Inner parts sit below the glass, so they shift with the view and follow the gaze.
  vec2 q=p-.16*vView.xy+uGaze*.17;
  float i=length(q);
  vec3 inside=vec3(.006,.007,.009);
  inside+=vec3(.021,.026,.033)*exp(-sq((i-.45)/.055))+vec3(.013,.017,.022)*exp(-sq((i-.60)/.03));
  inside+=vec3(.032,.040,.050)*exp(-dot((q-vec2(.12,-.20))*4.4,(q-vec2(.12,-.20))*4.4));
  inside*=smoothstep(.17,.26,i);
  inside+=ringLight()*uLevel.x*(.05+.95*uLevel.y)*exp(-sq((i-.52)/.035));
  vec3 glass=inside+vec3(.92,.96,1.)*studio(reflect(-v,n))*(.055+.5*pow(1.-clamp(dot(n,v),0.,1.),4.));
  vec2 h=p-vec2(-.14,.28);
  glass+=vec3(.95,.98,1.)*exp(-dot(h*vec2(8.,7.),h*vec2(8.,7.)));
  h=p-vec2(.20,.20);
  glass+=.30*exp(-dot(h*13.,h*13.));
  c=mix(c,glass,lens);

  // Lids are cut from the face fabric. Every edge is a line, so moods can tilt or curve it.
  float open=uLid.x;
  float top=mix(-.16,1.12,open)-p.y;
  top=min(top,mix(2.1,.24,uBrow.x)-dot(p,vec2(-side*sin(.5*uBrow.x),cos(.5*uBrow.x))));
  top=min(top,mix(2.1,.20,uBrow.y)-dot(p,vec2(side*sin(.55*uBrow.y),cos(.55*uBrow.y))));
  float low=p.y-mix(-1.14,-.16,1.-open);
  float cheek=mix(-1.2,-.08,clamp(max(uLid.y,uLid.z*.85),0.,1.))+.34*uLid.y*(1.-2.2*p.x*p.x);
  low=min(low,p.y-cheek-uBrow.z*side*p.x*.4);
  low=min(low,p.y-mix(-1.2,-.55,uLid.w));
  float gap=min(top,low), la=max(.006,.8*fwidth(gap));
  float lid=1.-smoothstep(-la,la,gap);
  vec3 part=partEyes;
  if(lid>0.) {
    vec3 soft=normalize(vFlat);
    float ao=1.-.55*exp(-max(0.,-gap)/.07)-.30*smoothstep(.8,1.,r);
    vec3 wool=uFront*weave(vObj.xy,.0105);
    vec3 fold=mix(cloth(wool,soft,v,ao),gloss(soft,v)+.02*exp(-max(0.,-gap)/.05),uGlass);
    c=mix(c,fold,lid);
    part=mix(part,partTrim,lid);
  }
  color=vec4(partTint(finish(c),part),1.);
}
