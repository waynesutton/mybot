import { ENAMEL_GLSL, TEETH_GLSL } from "./person-teeth-shader";
// The inside of the People mouth. The lips' opening is painted with a palate,
// cheeks and teeth found by projecting each sight line in head space, in
// millimeters. The tongue is a mesh, and shares the teeth to slide between them.
export const MOUTH_GLSL = /* glsl */ `
${TEETH_GLSL}
${ENAMEL_GLSL}
// Only fragments enclosed by the moving inner lips can show the mouth.
vec3 mouthColour(){
  float uJaw=uMouth.z, disc, unused;
  vec3 local=(vP-vec3(0.,uMouth.xy))*1000.;
  vec3 view=normalize(uCam-vP);
  vec2 p=archHit(local,view,0.,disc).xy;
  float side=abs(p.x);
  float light=(1.-smoothstep(6.,30.,side))*smoothstep(0.,210.,disc)*smoothstep(.07,.47,view.z);
  // Look past the teeth. The roof and cheeks catch light near the lips and
  // the throat falls away behind the back of the tongue.
  vec2 ray=view.xy/max(view.z,.2);
  vec2 wall=local.xy-ray*(local.z+22.), back=local.xy-ray*(local.z+50.);
  float roofY=5.-3.*uJaw-.011*wall.x*wall.x;
  float roof=smoothstep(-11.,3.,wall.y-roofY);
  float cheek=smoothstep(9.,24.,abs(wall.x)/uMouth.w);
  vec3 lining=mix(vec3(.19,.045,.050),vec3(.46,.165,.155),.75*roof+.42*cheek*(1.-roof));
  // Shallow ridges cross the roof behind the incisors.
  lining*=1.+.10*roof*sin(1.5*wall.y+.05*wall.x*wall.x+2.*vn(vec3(wall*.35,2.)))*(1.-smoothstep(4.,13.,abs(wall.x)));
  vec2 hole=(back-vec2(0.,-11.-12.*uJaw))/vec2(17.,12.+4.*uJaw);
  float throat=1.-smoothstep(.45,1.30,length(hole)+.12*vn(vec3(back*.16,4.)));
  vec3 deep=vec3(.062,.013,.018);
  // The uvula hangs in the middle of the arch at the back.
  vec2 drop=(back-vec2(.4,-2.5-10.*uJaw))/vec2(2.9,6.6);
  float uvula=(1.-smoothstep(.55,1.15,length(drop)))*smoothstep(.42,.74,uJaw);
  vec3 colour=mix(lining*(.34+.66*light),deep,throat);
  colour=mix(colour,vec3(.25,.068,.070)*(.7+.5*smoothstep(-.6,.5,drop.x)),.62*uvula);
  float raised=smoothstep(.27,.87,vAction.x);
  // The lips shade the first few millimeters behind them, the upper one most.
  float under=smoothstep(-2.,3.,local.y);
  float lipShade=mix(mix(.80,.50,under),1.,smoothstep(0.,.16+.14*under,vZ2.w));
  // Smaller lower incisors, recessed behind the wet lip.
  vec2 low=archHit(local,view,lowerArch(),unused).xy;
  float lowPx=max(.02,.7*length(fwidth(low))), px=max(.02,.7*length(fwidth(p)));
  Crown L=lowerTeeth(low,lowPx);
  // Both rows share one enamel. The lower one only sits a little further into the shade.
  float lowAo=.80*(1.-.5*smoothstep(8.,24.,abs(low.x)))*mix(.75,1.,lipShade);
  vec3 lowers=mix(enamel(L,low,view,lowPx,lowAo),gumTissue(L,low,view,lowPx,.6*lowAo),L.gum);
  vec4 lowSteel=braces(L,view,lowPx,lowAo);
  colour=mix(colour,pow(aces(mix(lowers,lowSteel.rgb,lowSteel.a)),vec3(1./2.2)),L.mask);
  Crown T=upperTeeth(p,px);
  // The cheeks close in on the back teeth and leave a soft dark corridor.
  float ao=lipShade*(1.-.60*smoothstep(13.,30.,side))*mix(.86,1.,smoothstep(.05,.47,view.z));
  vec3 crowns=enamel(T,p,view,px,ao);
  crowns=mix(crowns,gumTissue(T,p,view,px,.92*ao),T.gum);
  vec4 steel=braces(T,view,px,ao);
  crowns=mix(crowns,steel.rgb,steel.a);
  colour=mix(colour,pow(aces(crowns),vec3(1./2.2)),T.mask);
  // Shade both corners as lip contact at rest. The deep cavity is visible only as the jaw opens.
  vec3 contact=mix(vec3(.19,.073,.061),vec3(.36,.153,.128),smoothstep(.035,.52,uSkin.r));
  // Match the recessed line between the lips to the chosen pigment.
  contact=mix(contact,sqrt(uLip.rgb)*vec3(.28,.19,.21),uLip.a);
  float recess=mix(.75,1.,smoothstep(0.,.20,vZ2.w));
  float bounce=raised*T.mask;
  float fill=mix(light,1.-pow(1.-light,3.4),bounce);
  float fold=raised*smoothstep(15.,25.,abs(local.x)/uMouth.w);
  // An open mouth lets light reach the cheeks instead of closing to a dark line.
  float wide=smoothstep(.16,.46,uJaw)*(1.-.6*raised);
  fill=mix(fill,1.,.72*wide);
  vec3 inside=mix(contact*(.59+.42*fold),colour*mix(recess,1.,max(.9*T.mask,.8*L.mask)),fill);
  // The corners touch first during "oo". Keep the small crease there
  // the colour of a closed lip even while the centre is open.
  float cover=smoothstep(.2,.91,uRound.y)*(1.-smoothstep(.38,.72,uJaw));
  float corner=cover*smoothstep(6.,12.,abs(local.x));
  // Expose the enamel as the smiling lip lifts, before the jaw drops.
  float reveal=smoothstep(.035-.026*raised,.115-.055*raised,uJaw);
  // A lip bite can expose the incisor edge with the jaw still closed.
  float tuck=uMidface.w*(1.-smoothstep(5.,14.,abs(local.x+1.)));
  // The open side reveals the shadow under the upper teeth.
  colour=mix(colour,deep,uMidface.w*max(.8*(1.-T.mask),.85*smoothstep(5.,12.,side)));
  return mix(contact,mix(inside,colour,tuck),max(reveal,tuck)*(1.-corner));
}
`;

export const TONGUE_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aT;
uniform mat4 uVP; uniform mat4 uM; uniform vec4 uMouth;
out vec3 vP; out vec3 vN; out vec4 vT; out vec3 vLocal;
void main(){
  vLocal=aP; vT=aT; vN=aN;
  vP=aP/1000.+vec3(0.,uMouth.xy);
  gl_Position=uVP*(uM*vec4(vP,1.));
}`;

// uTongue: half width, distance out of the mouth, wetness, colour. uLipAt: lower lip rim.
export const tongueFS = (noise: string): string => /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec4 vT; in vec3 vLocal; out vec4 o;
uniform vec3 uCam; uniform vec4 uMouth; uniform vec2 uRound; uniform vec4 uTongue; uniform vec2 uLipAt; uniform float uSmile; uniform float uDark;
${noise}
${TEETH_GLSL}
// Two sizes of papillae. Fine pale threads cover the top, and a few round red
// ones show through near the tip and edges.
float threads(vec2 q){
  vec2 cell=floor(q); float best=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 c=cell+vec2(i,j);
    vec2 r=q-c-.18-.64*vec2(h3(vec3(c,1.)),h3(vec3(c,5.)));
    best=min(best,dot(r,r));
  }
  return exp(-3.4*best);
}
float buds(vec2 q,float size){
  vec2 cell=floor(q); vec3 key=vec3(cell,9.);
  vec2 r=fract(q)-.25-.5*vec2(h3(key),h3(key+3.));
  return exp(-dot(r,r)/size)*step(.44,h3(key+7.));
}
// Height in millimeters, then the parts of it that also tint the skin.
vec4 surface(vec2 skin,float u,float dorsal,float fine,float coarse){
  // Rows of papillae spread from the groove towards the edges and tip.
  vec2 rows=skin*vec2(1.95,1.45)+vec2(0.,.16*abs(skin.x))+.9*vn(vec3(skin*.55,1.));
  float bump=mix(threads(rows),vn(vec3(rows*1.9,6.)),.45);
  float red=buds(skin*.58+3.,.017)*dorsal*(1.-smoothstep(15.,34.,skin.y)*(1.-smoothstep(.45,.9,u)));
  float patchy=vn(vec3(skin*vec2(.55,.42),8.)), broad=vn(vec3(skin*vec2(.19,.13),3.));
  return vec4(.13*(bump-.45)*dorsal*fine+.12*red*coarse+.42*(patchy-.5)*coarse+1.15*(broad-.5),bump,red,patchy);
}
void main(){
  float across=vT.x, tip=vT.y, top=vT.z, past=vT.w;
  vec3 V=normalize(uCam-vP), Ng=normalize(vN);
  if(dot(Ng,V)<0. && past<=0.) Ng=-Ng;
  float u=abs(across)/uTongue.x;
  float dorsal=smoothstep(-.10,.42,top);
  vec2 skin=vec2(across,tip);
  float px=length(fwidth(skin));
  float fine=1.-smoothstep(.16,.62,px), coarse=1.-smoothstep(.5,1.8,px);
  float coat=dorsal*smoothstep(1.5,9.,tip)*(1.-smoothstep(.62,1.02,u));
  vec4 grain=surface(skin,u,dorsal,fine,coarse);
  float bump=grain.y, red=grain.z, patchy=grain.w, broad=vn(vec3(skin*vec2(.19,.13),3.));
  // Measure the slope along the skin itself. Screen derivatives of the relief
  // would shade it in blocks of two pixels.
  vec2 sx=dFdx(skin),sy=dFdy(skin); vec3 dx=dFdx(vLocal),dy=dFdy(vLocal);
  float det=sx.x*sy.y-sx.y*sy.x; det=abs(det)<1e-9?1e-9:det;
  vec3 tA=(dx*sy.y-dy*sx.y)/det, tB=(dy*sx.x-dx*sy.x)/det;
  tA/=max(1.,dot(tA,tA)); tB/=max(1.,dot(tB,tB));
  float e=max(.09,.6*px);
  vec2 rise=(vec2(surface(skin+vec2(e,0.),u,dorsal,fine,coarse).x,surface(skin+vec2(0.,e),u,dorsal,fine,coarse).x)-grain.x)/e;
  vec3 slope=rise.x*tA+rise.y*tB;
  slope*=min(1.,.95/max(length(slope),.001));
  vec3 N=normalize(Ng-slope), Nd=normalize(Ng-.42*slope);
  // Pink muscle, redder at the rim, with a thin pale coat along the middle.
  vec3 pink=mix(vec3(.58,.225,.21),vec3(.50,.085,.10),uTongue.w);
  pink=mix(pink,vec3(.535,.148,.152),1.-abs(2.*uTongue.w-1.));
  vec3 alb=pink*mix(vec3(1.),vec3(1.,.56,.62),smoothstep(.42,1.,u)*.85+.35*(1.-smoothstep(0.,8.,tip)));
  vec3 pale=mix(pink,vec3(.66,.40,.36),.55);
  alb=mix(alb,pale,coat*(.36+.26*broad)*(.70+.55*bump*fine+.18*(1.-fine)));
  alb*=1.-.15*(1.-bump)*dorsal*fine;
  alb=mix(alb,vec3(.58,.095,.105),.62*red*coarse);
  alb*=mix(.90,1.08,patchy);
  float groove=exp(-pow(across/(.75+.035*uTongue.x),2.))*dorsal*smoothstep(4.,14.,tip);
  alb*=1.-vec3(.12,.20,.19)*groove;
  // Underneath it is smooth, darker and slightly blue where veins run.
  float vein=exp(-pow((abs(across)-.38*uTongue.x-.6*sin(.35*tip))/.9,2.));
  alb=mix(mix(vec3(.40,.105,.125),vec3(.27,.085,.15),.45*vein),alb,smoothstep(-.55,.15,top));
  alb*=mix(1.,.86,uDark);
  // Light fades quickly behind the lips. The upper lip and teeth shade the top.
  float inside=clamp((uLipAt.y+3.-vLocal.z)/34.,0.,1.);
  float gap=smoothstep(.06,.55,uMouth.z);
  float ao=mix(1.,mix(.08,.23,gap),smoothstep(0.,1.,inside*1.4));
  ao*=1.-.20*smoothstep(-11.,-2.,vLocal.y)*smoothstep(-16.,-2.,vLocal.z)*(1.-smoothstep(3.,9.,vLocal.z));
  ao*=1.-.20*groove;
  float shade=mix(1.,.62,(1.-smoothstep(-.8,.1,top))*smoothstep(0.,4.,past));
  float wet=uTongue.z;
  float rough=mix(.50,.25,wet)+.07*coat*(bump-.3)*fine+.03*coat;
  float nv=clamp(dot(N,V),1e-3,1.);
  vec3 col=vec3(0.),reflection=vec3(0.);
  vec3 Ls[3]=vec3[3](L0,L1,L2), Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  // Drier patches break the film into the small highlights seen up close.
  float film=mix(mix(.22,.42,wet),1.,smoothstep(.30,.68,.42*vn(vec3(skin*vec2(1.5,1.),12.))+.34*vn(vec3(skin*vec2(.42,.27),5.))+.24*broad+.18*(1.-coat)))*mix(1.,.50+.9*bump,fine*dorsal);
  // The corner of the lips hides the studio light from the edge beside it.
  film*=1.-.75*smoothstep(.62,.95,u)*(1.-smoothstep(2.,16.,past));
  for(int i=0;i<3;i++){
    vec3 L=Ls[i]; float ndl=dot(Nd,L);
    vec3 wrap=vec3(.62,.30,.27)*uStudio.w;
    vec3 d=clamp((vec3(ndl)+wrap)/(1.+wrap),0.,1.);
    vec3 H=normalize(L+V); float nl=max(dot(N,L),0.), nh=max(dot(N,H),0.);
    float F=.03+.97*pow(1.-max(dot(H,V),0.),5.);
    float spec=(.62*D_GGX(nh,rough)+.38*D_GGX(nh,max(.17,rough*.6)))*V_SM(nl,nv,rough)*F*nl;
    spec*=(.35+2.6*wet*(1.-.48*wet))*film*uStudio.z*ao*ao;
    spec=spec/(1.+1.25*spec);
    reflection+=Cs[i]*spec*shade;
    col+=Cs[i]*(alb*d*.35*ao+spec)*shade;
  }
  // The studio softbox lies along the wet sides as a broad, broken sheen.
  vec3 box=normalize(V+.7*L0+.45*L1);
  vec3 sheen=vec3(.26,.225,.235)*pow(max(0.,dot(N,box)),12.)*film*film*wet*(1.-.3*wet)*mix(.45,1.,smoothstep(.25,.75,u))*uStudio.z*ao*ao*shade*keyTint();
  reflection+=sheen; col+=sheen;
  col+=alb*hemi(Nd)*.40*ao*shade;
  // Red light carries through the thin rim.
  col+=vec3(.085,.014,.012)*pow(1.-nv,2.2)*ao*shade;
  vec3 pigmentOut=alb;
  vec3 lit=inspectLayer(vP.x,fxA(pow(aces(col),vec3(1./2.2))),N,pigmentOut,ao*shade,reflection);
  // Teeth in front of the tongue stay visible. Blend them so the edge stays smooth.
  float unused, behind;
  vec3 hit=archHit(vLocal,V,0.,unused);
  behind=smoothstep(-.2,1.2,hit.z-vLocal.z)*smoothstep(.05,.2,V.z);
  float px_=max(.02,.7*length(fwidth(hit.xy)));
  float cover=upperTeeth(hit.xy,px_).mask*behind;
  hit=archHit(vLocal,V,lowerArch(),unused);
  behind=smoothstep(-.2,1.2,hit.z-vLocal.z)*smoothstep(.05,.2,V.z);
  cover=max(cover,lowerTeeth(hit.xy,px_).mask*behind);
  // Closed lips hide the mouth. Appear with the rest of it as they part.
  float raised=smoothstep(.27,.87,uSmile);
  float reveal=mix(smoothstep(.05-.026*raised,.16-.055*raised,uMouth.z),1.,smoothstep(-4.,1.,vLocal.z-uLipAt.y));
  // The root sinks into the throat.
  reveal*=1.-smoothstep(30.,46.,uLipAt.y-vLocal.z);
  float alpha=(1.-cover)*reveal;
  o=vec4(partTint(lit,partMouth)*alpha,alpha);
}`;
