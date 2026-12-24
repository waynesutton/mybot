// People teeth. Each crown has its own outline in millimeters, so the edges stay
// sharp at any zoom, and its own curved face for the studio lights to catch.
// Kept apart from the mouth because the tongue slides between the same teeth.
export const TEETH_GLSL = /* glsl */ `
uniform vec4 uTeeth;   // size and squareness, -1..1; unevenness, 0..1; brightness, 0..1
uniform vec4 uBite;    // length, -1..1; front gap, gums and lower teeth, 0..1
uniform vec2 uSet;     // natural, veneers, worn, braces; how far the smile is open
// Where the sight line meets a curved dental arch, dz in front of the upper one.
vec3 archHit(vec3 local,vec3 view,float dz,out float disc){
  // The front teeth stay centred while the premolars recede in a
  // three-quarter view.
  vec2 ray=view.xy/max(view.z,.08);
  vec2 plane=local.xy-ray*(local.z-dz);
  float radius=31.*uMouth.w;
  float a=1.+ray.x*ray.x, b=radius+ray.x*plane.x;
  disc=b*b-a*plane.x*plane.x;
  float z=-plane.x*plane.x/max(.1,b+sqrt(max(0.,disc)));
  vec2 p=plane+ray*max(-18.,z);
  return vec3(p.x/uMouth.w,p.y,z+dz);
}
// Width and height of the upper crowns, and how far they reach below the lip seam.
// The small end of both sliders has more travel, because large teeth stop looking
// human long before small ones do.
vec3 upperSize(){
  float size=uTeeth.x, length_=uBite.x;
  return vec3(1.+size*(size<0.?.15:.09), 1.+size*(size<0.?.22:.09),
    3.70+size*(size<0.?1.05:.50)+length_*(length_<0.?2.20:1.25));
}
// Brackets sit halfway up the part of the tooth a smile shows.
float braceLevel(){vec3 fit=upperSize(); return .52*(fit.z+4.6)/fit.y;}
struct Crown {
  float mask;      // inside the outline
  float across;    // -1 towards the midline, 1 away from it
  float gap;       // millimeters to the neighbouring tooth
  float height;    // millimeters from the biting edge
  float gum;       // above the scalloped gumline
  float wide;      // half its width
  float wire;      // millimeters above the wire of a brace, level across the arch
  float row;       // 0 upper, 1 lower
  float neck;      // millimeters below the gumline
  float tooth;     // 0 is the central incisor
  vec3 normal;
};
// One corner of the biting edge, an arc of radius r.
float corner(float fromSide,float r){
  float q=clamp(1.-fromSide/r,0.,1.);
  return r*(1.-sqrt(max(0.,1.-q*q)));
}
// row 0 is the upper teeth, 1 the lower. y is measured up from the edge of the
// centre pair towards the gum, whichever way the row faces.
Crown crown(float px,float x,float y,float row){
  float up=1.-row, space=1.25*uBite.y*up;
  bool veneer=abs(uSet.x-1.)<.5, worn=abs(uSet.x-2.)<.5;
  float side=x<0.?-1.:1., ax=abs(x)-space;
  // Widths as they appear from the front. The arch turns the rest away.
  vec4 a=mix(vec4(0.,7.5,13.4,19.2),vec4(0.,5.1,10.5,16.4),row);
  vec3 b=mix(vec3(23.4,26.8,30.2),vec3(21.6,25.8,29.4),row);
  float i=step(a.y,ax)+step(a.z,ax)+step(a.w,ax)+step(b.x,ax)+step(b.y,ax);
  float from=i<.5?a.x:i<1.5?a.y:i<2.5?a.z:i<3.5?a.w:i<4.5?b.x:b.y;
  float to=i<.5?a.y:i<1.5?a.z:i<2.5?a.w:i<3.5?b.x:i<4.5?b.y:b.z;
  float half_=.5*(to-from), t=(ax-from)/half_-1.;
  vec3 key=vec3(i,side*2.+5.,3.+7.*row);
  // Most people sit near the middle. The natural end crowds and tips them further.
  float loose=veneer?0.:uTeeth.z*(.4+1.6*uTeeth.z*uTeeth.z*1.25);
  vec3 odd=(vec3(h3(key),h3(key+11.),h3(key+23.))-.5)*loose;
  bool front=i<1.5, canine=i>1.5&&i<2.5;
  // Laterals stop short of their neighbours. Behind the canine the edges climb.
  float rise=i<.5?0.:i<1.5?.85:i<2.5?.10:i<3.5?.70:i<4.5?1.15:1.6;
  rise*=mix(1.,.35,row)*(worn?.45:1.);
  float h=y-rise-.62*odd.x*(i<.5?.4:1.);
  // Years of use flatten the edges and leave them a little uneven.
  if(worn) h-=.30+.55*smoothstep(.35,.85,vn(vec3(x*.42,3.,7.+row)))+.10*vn(vec3(x*1.3,9.,2.));
  // A crown leans a degree or two towards the midline.
  t+=(.045+.16*odd.y)*(h-4.5)/half_*.35;
  float near=(1.-abs(t))*half_;
  float round_=exp2(-.95*uTeeth.y)*(worn?.55:1.);
  float r=(t<0.?(i<.5?.70:1.25):(i<.5?1.55:2.05))*round_*mix(1.,.7,row);
  float cut=corner(near,min(r,half_*.95));
  if(canine) cut=max(cut*.7,(1.75-.5*uTeeth.y)*pow(abs(t+.08),1.45)*mix(1.,.6,row));
  else if(!front) cut=max(cut,(1.15-.3*uTeeth.y)*pow(abs(t),1.8));
  // New incisors keep a trace of three lobes along the edge.
  if(front&&!veneer&&!worn) cut+=.055*cos(t*7.4)*(.3+uTeeth.z);
  // The gumline sits highest over the centre pair and the canines.
  float tall=(i<.5?10.9:i<1.5?9.5:i<2.5?11.:i<3.5?9.1:8.3)*mix(1.,.80,row);
  // The gumline belongs to the skull. Shorter teeth end higher, not lower down the gum.
  if(up>.5){ vec3 fit=upperSize(); tall=(tall-4.75+fit.z)/fit.y-4.9*(uBite.z-.35); }
  float line=tall-(front?3.3:2.7)*pow(min(1.15,abs(t)),2.1);
  Crown c;
  c.wide=half_; c.wire=y-(row>.5?3.3:braceLevel()); c.row=row; c.neck=line-h; c.height=h-cut; c.across=t; c.gap=near; c.tooth=i;
  c.mask=smoothstep(-.6*px,.6*px,h-cut);
  c.gum=smoothstep(-.7*px-.08,.7*px+.08,h-line);
  // A gap is open below the point of gum between the front pair.
  c.mask*=max(c.gum,smoothstep(-.6*px,.6*px,ax));
  // The face is nearly flat and turns quickly at each side, the edge and the gum.
  float turn=.16*t+sign(t)*(.20*smoothstep(.45,.95,abs(t))+.62*smoothstep(.80,1.,abs(t)));
  if(front) turn+=.030*sin(t*8.2)*smoothstep(8.5,3.,h);
  if(canine) turn+=.16*sign(t)*smoothstep(.05,.4,abs(t));
  turn+=.20*odd.z;
  float pitch=.10-.34*smoothstep(2.4,0.,c.height)+.30*smoothstep(tall-3.6,tall,h+(tall-line));
  float swing=clamp(x/31.,-.9,.9);
  vec3 out_=vec3(sin(swing),0.,cos(swing)), along=vec3(cos(swing),0.,-sin(swing));
  c.normal=normalize(out_+along*side*turn+vec3(0.,(up*2.-1.)*pitch,0.));
  return c;
}
// The upper row stays fixed to the skull.
Crown upperTeeth(vec2 p,float px){
  vec3 fit=upperSize();
  float arch=p.y-.003*p.x*p.x, x=(p.x+.14)/fit.x;
  // Follow the curve of a smile. The lower lip runs parallel to it.
  float y=(arch+fit.z-.0052*x*x)/fit.y;
  Crown c=crown(px/fit.y,x,y,0.);
  float cover=smoothstep(.2,.91,uRound.y)*(1.-smoothstep(.38,.72,uMouth.z));
  c.mask*=(1.-.96*cover)*(1.-smoothstep(14.,17.,c.height))*(1.-smoothstep(28.,30.5,abs(p.x)));
  return c;
}
// The lower incisors are narrower and stand almost level. They travel with the jaw.
Crown lowerTeeth(vec2 p,float px){
  float jaw=uMouth.z, scale=1.+.09*uTeeth.x, arch=p.y-.003*p.x*p.x;
  // Smiling parts the lips more than the teeth, so the lower row stays close
  // behind the upper edges until the jaw really opens.
  float show=uBite.w*uSet.y, bite=max(0.,jaw-.115*uSet.y);
  // It also follows the length of the upper teeth, or short ones would leave a hole.
  float bottom=arch+3.55-.5*uSet.y*(4.75-upperSize().z)-1.1*(show-.5*uSet.y)+bite*(18.9+3.8*jaw);
  // The lower lip covers this row in a smile unless the slider brings it up.
  bottom+=2.4*uSet.y*(1.-smoothstep(.45,1.,uBite.w))*(1.-smoothstep(.16,.36,jaw));
  float x=(p.x-.35)/scale;
  Crown c=crown(px/scale,x,-(bottom+.0045*x*x)/scale,1.);
  c.mask*=max(smoothstep(.24,.44,jaw),smoothstep(.04,.20,show)*smoothstep(.05,.11,jaw))*(1.-smoothstep(20.,26.,abs(p.x)));
  return c;
}
// The jaw swings back as it opens and takes the lower row with it.
float lowerArch(){return -16.*uMouth.z;}
`;

// Needs the studio lights from NOISE. Returns linear light before the tone curve.
export const ENAMEL_GLSL = /* glsl */ `
vec3 enamel(Crown c,vec2 p,vec3 V,float px,float ao){
  bool veneer=abs(uSet.x-1.)<.5, worn=abs(uSet.x-2.)<.5;
  float bright=clamp(uTeeth.w+(veneer?.22:worn?-.16:0.),0.,1.);
  vec3 body=mix(mix(vec3(.46,.37,.24),vec3(.68,.615,.505),min(1.,2.*bright)),vec3(.80,.79,.76),max(0.,2.*bright-1.));
  // Dentin warms the neck of each tooth and the canine. The edge is clearer and cooler.
  float neck=smoothstep(3.5,9.,c.height);
  body*=mix(vec3(1.),vec3(.97,.885,.76),(.70*neck+.35*float(c.tooth>1.5&&c.tooth<2.5))*(1.-.6*bright)*(veneer?.15:worn?1.5:1.));
  vec3 key=vec3(c.tooth,p.x<0.?1.:2.,9.);
  body*=1.+.05*(h3(key)-.5);
  float clear=smoothstep(1.7,.15,c.height)*float(c.tooth<2.5)*(veneer?.15:1.)*(1.-.6*c.row);
  // Fine stains settle into the thin edge of a worn tooth.
  if(worn) body*=1.-vec3(.10,.17,.26)*smoothstep(.75,.1,c.height);
  body=mix(body,body*vec3(.80,.86,.90),.55*clear);
  // Faint growth lines and cloudiness, only where a pixel can hold them.
  float close=1.-smoothstep(.05,.22,px);
  float cloud=vn(vec3(p*vec2(.75,.42),c.tooth*3.));
  body*=.965+.07*cloud;
  vec3 N=c.normal;
  // Shallow furrows run down the face and break up its highlight.
  if(!veneer) N=normalize(N+vec3(.045*sin(c.across*5.3+c.tooth*2.)*smoothstep(1.,3.,c.height),0.,0.));
  N=normalize(N+vec3(.018*(vn(vec3(p*vec2(3.1,.5),4.))-.5),.030*sin(p.y*7.5+cloud*3.),0.)*close);
  vec3 d=vec3(0.),s=vec3(0.);
  vec3 Ls[3]=vec3[3](L0,L1,L2), Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  float nv=clamp(dot(N,V),.05,1.);
  for(int i=0;i<3;i++){
    float ndl=dot(N,Ls[i]);
    // Enamel scatters light, so the shaded side never goes black.
    d+=Cs[i]*clamp((vec3(ndl)+vec3(.42,.36,.30))/vec3(1.42,1.36,1.30),0.,1.);
    vec3 H=normalize(Ls[i]+V); float nl=max(ndl,0.), nh=max(dot(N,H),0.);
    float F=.045+.955*pow(1.-max(dot(H,V),0.),5.);
    float g=D_GGX(nh,.20)*V_SM(nl,nv,.20)*F*nl;
    s+=Cs[i]*g/(1.+.7*g);
  }
  // The softbox shows as a narrow window on each crown.
  vec3 box=normalize(V+.62*L0+.35*L1);
  float window=pow(max(0.,dot(N,box)),64.)*(.55+.45*cloud);
  s+=vec3(.27,.27,.275)*window*keyTint()*(veneer?1.35:worn?.6:1.);
  vec3 lit=body*(d*.355+hemi(N)*.42)*ao+s*.62*uStudio.z*ao*ao;
  // Shade gathers where two crowns touch. The line itself is a tenth of a millimeter.
  float touch=.075+.05*smoothstep(3.,0.,c.height);
  float seam=clamp((touch-c.gap)/px+.5,0.,1.)*min(1.,1.6*touch/px);
  lit*=1.-vec3(.30,.35,.40)*exp(-c.gap*2.6);
  lit=mix(lit,lit*vec3(.30,.20,.15),.80*seam);
  if(abs(uSet.x-3.)<.5&&c.tooth<4.5)
    lit*=1.-.42*(1.-smoothstep(0.,.9,max(abs(c.across*c.wide)-1.2,abs(c.wire+.2)-1.2)));
  // The gum casts a thin shadow on the neck of the tooth.
  lit*=1.-vec3(.20,.27,.28)*exp(-max(0.,c.neck)*1.9);
  return lit;
}
vec3 gumTissue(Crown c,vec2 p,vec3 V,float px,float ao){
  // Gums bulge over each root and dip between them. They are wet, with a fine dimpled skin.
  float over=max(0.,-c.neck);
  vec3 N=normalize(c.normal*vec3(1.35,1.,1.)+vec3(0.,.55*exp(-over*1.1)*-1.+.18,0.));
  float close=1.-smoothstep(.05,.2,px);
  N=normalize(N+vec3(vn(vec3(p*2.7,3.))-.5,vn(vec3(p*2.7,8.))-.5,0.)*.20*close);
  float ndl=clamp(dot(N,L0)*.7+.3,0.,1.);
  vec3 H=normalize(L0+V);
  vec3 tone=mix(vec3(.60,.265,.245),vec3(.43,.135,.135),smoothstep(.2,2.6,over));
  tone*=.93+.14*vn(vec3(p*vec2(.9,.5),5.));
  float wet=D_GGX(max(dot(N,H),0.),.24)*.030+.16*pow(max(0.,dot(N,normalize(V+.62*L0+.35*L1))),40.);
  return (tone*(ndl*.82+.22)+wet*vec3(1.,.93,.92))*ao;
}
// Steel brackets on the front ten teeth of each row, joined by one wire.
vec4 braces(Crown c,vec3 V,float px,float ao){
  if(abs(uSet.x-3.)>.5||c.tooth>4.5) return vec4(0.);
  float y=c.wire, x=c.across*c.wide;
  // Two pairs of rounded wings, joined by a base. The wire runs between them.
  vec2 q=abs(vec2(x,y));
  float wings=length(max(abs(q-vec2(.82,.92))-vec2(.30,.34),0.))-.20;
  float base=length(max(q-vec2(1.05,1.05),0.))-.20;
  float wire=abs(y)-.23;
  float plate=1.-smoothstep(-.6*px,.6*px,base), wing=1.-smoothstep(-.6*px,.6*px,wings), line=1.-smoothstep(-.6*px,.6*px,wire);
  vec3 H=normalize(L0+V);
  float round=clamp(1.+wings/.42,0.,1.);
  vec3 N=normalize(c.normal+vec3(sign(x)*sign(q.x-.82),sign(y)*sign(q.y-.92),0.)*round*.55);
  float lit=.30+.45*max(0.,dot(N,L0))+.9*pow(max(0.,dot(N,H)),30.);
  vec3 colour=vec3(.24,.245,.26)*plate*(.55+.45*max(0.,dot(c.normal,L0)));
  colour=mix(colour,vec3(.62,.63,.66)*lit,wing);
  // A round wire catches one bright line along its upper side.
  colour=mix(colour,vec3(.60,.61,.64)*(.22+1.15*exp(-pow((y-.07)*9.,2.))),line);
  return vec4(colour*ao,max(max(plate,wing),line)*(1.-c.gum));
}
`;
