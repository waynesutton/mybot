#version 300 es
precision highp float;
#include <parts>
uniform vec3 uCam, uSocket;
uniform vec2 uNarrow;
uniform vec4 uMotion, uLeft, uRight, uMood, uTint;
uniform float uDim, uMask;
in vec3 vPos, vNormal, vWorld;
flat in int part;
out vec4 color;

float sq(float x) { return x*x; }
float inside(float d, float w) { return 1.-smoothstep(-w,w,d); }
float line(float d, float width) { return exp(-sq(d/width)); }
float grain(vec3 p) {
  p=fract(p*.1031);
  p+=dot(p,p.yzx+33.33);
  return fract((p.x+p.y)*p.z)-.5;
}

// Broad overhead key, reflected floor and a strip light along the right edge.
vec3 coat(vec3 paint, vec3 n, vec3 v, float gloss) {
  vec3 key=normalize(vec3(-.54,.78,.57)), fill=normalize(vec3(.9,.24,.38));
  float k=clamp((dot(n,key)+.37)/1.37,0.,1.), f=max(0.,dot(n,fill));
  float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
  vec3 r=reflect(-v,n);
  vec3 light=vec3(.26,.237,.224)+vec3(.125,.15,.21)*(.5+.5*n.y);
  light+=vec3(.88,.88,.85)*k+vec3(.19,.18,.15)*f;
  float highlight=.10*pow(max(0.,dot(r,key)),10.)+.18*pow(max(0.,dot(r,fill)),18.);
  highlight+=.4*pow(max(0.,dot(r,normalize(vec3(-.16,.9,-.35)))),12.);
  float edge=smoothstep(-.7,.55,n.y)+.44*f;
  return paint*light + gloss*highlight + rim*(.18+gloss*.5)*edge*(.58+.42*paint);
}

vec3 optics(vec2 q, vec3 n, vec3 v, float wide) {
  float r=length(q), aa=max(.003,.65*fwidth(r));
  float voice=uMotion.w;
  // Diffuser above a cold white LED ring, shaded by the top of the socket.
  vec3 ice=mix(vec3(.145,.82,1.46),vec3(.025,.085,.57),smoothstep(-.37,.94,q.y));
  ice+=vec3(.38,.40,.39)*line(r-.525,.24);
  ice+=vec3(.36,.29,.23)*line(q.x-.68*q.y,.48);
  ice=mix(ice,uTint.rgb,clamp(uTint.w*1.6,0.,.84));
  ice*=.80+.16*n.y+.21*wide+.74*voice;
  ice+=vec3(.28,.67,.99)*voice*line(r-.67,.19);
  ice*=1.-.51*smoothstep(.92,1.,r);
  // Anodized barrel, fine concentric machining and coated convex glass.
  vec3 bezel=coat(vec3(.005,.008,.016),n,v,.08);
  bezel+=line(r-.425,.009)*.048+line(r-.369,.009)*.066;
  vec2 g=q-vec2(.012,-.008)-.045*uMotion.xy;
  float d=length(g)*(1.-.24*wide);
  vec3 glass=vec3(.002,.004,.012)+vec3(.014,.044,.082)*line(d-.22,.069);
  glass+=vec3(.023,.07,.115)*line(d-.143,.015);
  glass+=vec3(.018,.05,.07)*line(d-.305,.013);
  glass*=.17+.83*smoothstep(.09,.13,d);
  vec3 refl=reflect(-v,n);
  float box=inside(abs(refl.x+.43)-.15,.07)*inside(abs(refl.y-.43)-.25,.08);
  glass+=vec3(.35,.53,.79)*box+.019*max(refl.y,0.);
  glass+=vec3(.34,.62,.88)*line(length(g-vec2(.122,-.132)),.032);
  vec3 lens=mix(bezel,glass,inside(r-.337,aa));
  return mix(ice,lens,inside(r-.461,aa));
}

float groove(float d, float aa) {
  return 1.-.69*inside(abs(d)-.0026,aa)+.17*line(d-.006,aa+.002);
}
float screw(vec2 p, float aa) {
  float r=length(p);
  return 1.-.72*inside(r-.014,aa)+.21*inside(r-.010,aa)-.19*inside(r-.006,aa);
}

// Lowercase aumi in raised lettering on the breastplate.
float word(vec2 p) {
  float a=abs(length(p-vec2(-1.80,.48))-.48);
  a=min(a,length(vec2(p.x+1.32,p.y-clamp(p.y,0.,.96))));
  vec2 u=p-vec2(-.53,.40);
  float b=abs(length(vec2(u.x,u.y-clamp(u.y,0.,.56)))-.40);
  if(u.y>.56) b=length(vec2(abs(u.x)-.4,u.y-.56));
  vec2 m=vec2(abs(p.x-.94)-.38,p.y-.58);
  float c=abs(length(vec2(m.x,m.y-clamp(m.y,-.58,0.)))-.38);
  if(m.y<-.58) c=length(vec2(abs(m.x)-.38,m.y+.58));
  float i=min(length(vec2(p.x-2.14,p.y-clamp(p.y,0.,.96))),length(p-vec2(2.14,1.38))-.036);
  return min(min(a,b),min(c,i))-.107;
}

void main() {
  if(uMask>.5) { color=part<=1 ? vec4(1.,0.,0.,1.) : vec4(0.,1.,0.,1.); return; }
  vec3 n=normalize(vNormal), v=normalize(uCam-vWorld);
  vec3 p=vPos; p.x=abs(p.x);
  vec2 q=(p.xy-uSocket.xy)/uSocket.z;
  float side=sign(vPos.x);
  vec4 lid=side<0. ? uLeft : uRight;
  float aa=max(.00032,.62*max(length(dFdx(p)),length(dFdy(p))));
  vec3 yellow=vec3(1.02,.54,.078), ivory=vec3(.78,.716,.602);
  vec3 c, region=partTrim;
  if(part==0) {
    c=coat(yellow,n,v,.60);
    region=partHead;
    if(p.z>.20) {
      float r=length(q);
      if(r<1.09) {
        // Two sliding shutters meet along a curved seam. The aperture stays round at rest.
        float smile=side<0. ? uMood.x : uMood.y;
        float shut=lid.x*lid.x, scowl=lid.w, sad=max(0.,uMood.z-.08)*1.08;
        float arch=smile*(.34-.54*sq(q.x));
        float tilt=(scowl*.48-sad*.51+.18*uMood.w)*q.x;
        float narrow=side<0. ? uNarrow.x : uNarrow.y;
        float top=1.115-.56*narrow-.71*scowl-.44*sad-.22*lid.y+tilt;
        float bottom=-1.11+.29*narrow+smile*.72+.42*lid.y+arch;
        float split=-.09+.18*arch+.12*tilt;
        float gap=min(mix(top,split,shut)-q.y,q.y-mix(bottom,split,shut));
        if(r<1. && gap>0.) discard;
        if(r<1.) {
          c*=.92-.39*line(1.-r,.097)-.52*line(gap,.046);
          c+=.083*line(gap+.063,.025);
          region=partTrim;
        }
        c*=1.-.51*line(r-1.,.020);
        c+=.16*line(r-1.029,.015)*max(0.,-q.y);
      }
      // Round-ended speaker slots, each with a chamfer, shaded wall and perforated grille.
      vec2 slot=p.xy-vec2(.363,-.211);
      slot.x+=slot.y*.122;
      slot.y-=slot.x*.11;
      float row=clamp(floor(slot.y/.085+.5),-1.,1.);
      slot.y-=row*.085;
      float vent=length(vec2(max(0.,abs(slot.x)-.039),slot.y))-.0204;
      if(vent<.026) {
        float a=max(.00038,.58*fwidth(vent));
        c*=1.-.51*line(vent-.001,a+.003);
        c+=.23*line(vent-.005,a+.003)*smoothstep(-.01,.013,slot.y);
        float dots=length(fract(slot*vec2(135.,160.)+vec2(floor(slot.y*160.)*.5,0.))-.5);
        vec3 grill=vec3(.004,.006,.009)+.009*inside(dots-.28,a*160.);
        grill*=.41+.59*smoothstep(-.014,.012,-slot.y);
        grill+=vec3(.14,.59,.96)*line(vent+.011,.009)*smoothstep(.03,.31,uMotion.w-row*.15)*uMotion.w;
        c=mix(c,grill,inside(vent,a));
        region=mix(region,partTrim,inside(vent,a));
      }
    }
    // The two molded halves meet behind the temples.
    c*=groove(p.z+.126+.038*p.y,aa);
    if(p.x>.51) {
      float jack=length(p.yz-vec2(-.26,-.019));
      c*=1.-.71*inside(jack-.041,aa)+.26*inside(jack-.032,aa);
    }
    if(p.z<-.25) c*=screw(vec2(p.x-.394,abs(p.y+.02)-.317),aa);
  } else if(part==1) {
    c=optics(vec2(side*q.x,q.y),n,v,lid.z);
    region=partEyes;
  } else if(part==2) {
    region=partBody;
    c=coat(yellow,n,v,.68);
    c*=.69+.31*smoothstep(-1.08,-1.005,p.y)+.31*smoothstep(.015,.27,-p.y-1.045);
    c*=1.-.38*smoothstep(.57,.74,p.x)*line(p.y+1.29,.32);
    c*=groove(p.z+.16,aa);
    if(p.z>.39 && abs(p.y+1.53)<.13 && p.x<.37) {
      vec2 xy=vec2(vPos.x,p.y+1.59)/.112;
      float mark=word(xy);
      c*=1.-.38*inside(word(xy+vec2(-.021,.045)),aa*10.);
      c=mix(c,coat(ivory,n,v,.78),inside(mark,aa*9.));
    }
    if(p.z<-.3) c*=screw(vec2(p.x-.44,abs(p.y+1.58)-.38),aa);
  } else if(part==6 || part==7) {
    region=partBody;
    c=coat(ivory,n,v,.52);
    c*=.46+.54*smoothstep(.63,.844,p.x);
    if(part==6) {
      if(p.y> -1.66) c*=groove(p.x-1.017,aa);
      c*=1.-.52*line(length(p.xy-vec2(1.045,-1.427))-.23,.046);
      c*=1.-.22*line(p.y+1.77,.047);
    } else {
      float d=length(p.xy-vec2(1.045,-1.427));
      c*=groove(abs(p.z+.018)-.227,aa);
      if(p.z>.26) c*=1.-.15*line(d-.147,.003);
    }
  } else {
    vec3 paint=part==5 ? vec3(.23,.227,.212) : part==9 ? vec3(.58,.021,.01) : vec3(.007,.010,.013);
    c=coat(paint,n,v,part==5 ? 1.52 : .102);
    if(part==3) {
      c*=groove(p.y+.695,aa);
      c*=.24+.71*smoothstep(.72,.88,-p.y);
      c*=1.-.55*line(p.y+1.035,.085);
    } else if(part==8 || part==10) {
      if(part==10) c*=.54+.55*smoothstep(.42,.64,abs(sin(p.y*235.)));
      float rib=sin((p.y+p.x*.64)*590.)*sin((p.z-p.y*.42)*700.);
      c*=1.+.29*rib*(1.-smoothstep(.001,.003,aa));
    }
  }
  c*=1.+.036*grain(floor(vPos*850.));
  color=vec4(partTint(pow(max(c*uDim,0.),vec3(1./2.2)),region),1.);
}
