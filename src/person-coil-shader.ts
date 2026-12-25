import { CHEEK_AIR } from "./person-cheek-shader";
import { NOISE, SCALP } from "./person-real-shaders";

// One helix per instance, bent on the GPU. The strip buffer walks along it.
const FRAME = /* glsl */ `#version 300 es
uniform mat4 uVP; uniform mat4 uM; uniform vec3 uCam;
uniform vec3 uSway, uTrail, uSwing, uShift, uUp; uniform float uSwayAmt;
${CHEEK_AIR}// The mass of hair trails the head by its distance from the scalp.
vec3 drift(vec3 p, float free, float seed){
  vec3 turn=mix(uSway,uTrail,.35+.5*free), arm=p-vec3(0.,.041,0.);
  vec3 lag=(uShift*.8-cross(turn,arm))*(.72+.5*free+.14*seed);
  lag+=(vec3(0.,1.,0.)-uUp)*.012*free;
  return lag*min(1.,.020/max(length(lag),1e-6))*free*uSwayAmt+hairAir(p);
}
`;

export const COIL_VS = FRAME + /* glsl */ `
layout(location=0) in vec4 aBase; layout(location=1) in vec4 aAxis; layout(location=2) in vec4 aCurl;
layout(location=3) in vec4 aFace; layout(location=4) in vec4 aTip; layout(location=5) in vec4 aMeta; layout(location=6) in vec2 aStrip;
uniform float uPixel;
out vec3 vP; out vec3 vT; out vec3 vN; out vec4 vHair; out vec3 vMix; out float vSide;
const float TAU=6.2831853;
vec3 strand(float s, vec3 e1, vec3 e2){
  float seed=aCurl.z, hand=sign(aAxis.w);
  // Real curls tighten, relax and kink along their length.
  float a=TAU*(aCurl.x+hand*aCurl.y*(s+.055*sin(TAU*(1.3*s+seed))));
  float r=abs(aAxis.w)*(.72+.34*sin(TAU*(.9*s+seed*7.)));
  vec3 round_=r*(cos(a)*e1+sin(a)*e2);
  if(aMeta.w<.5){
    // Rooted hairs start on the skin and open into the curl.
    float a0=TAU*aCurl.x; round_=round_*smoothstep(0.,.3,s)-r*smoothstep(0.,.3,s)*(cos(a0)*e1+sin(a0)*e2)*.6;
  }
  vec3 bow=(e1*sin(seed*39.)+e2*cos(seed*39.))*aBase.w*.22*s*(1.-s);
  return aBase.xyz+aAxis.xyz*aBase.w*s+round_+bow;
}
void main(){
  float s=aStrip.x;
  vec3 e1=normalize(cross(aAxis.xyz,abs(aAxis.y)<.92?vec3(0.,1.,0.):vec3(1.,0.,0.))), e2=cross(aAxis.xyz,e1);
  vec3 p=strand(s,e1,e2), t=normalize(strand(s+.012,e1,e2)-strand(s-.012,e1,e2)+aAxis.xyz*1e-7);
  p+=drift(p,aMeta.y,aCurl.z);
  vec3 view=uCam-p; float away=length(view);
  vec3 right=cross(view,t);
  // Half a pixel wide at least, or a hair's real width once that is larger.
  float hair=.000052*aMeta.z, radius=clamp(.55*uPixel*away,hair,.00036);
  p+=aStrip.y*radius*(1.-.72*s*s)*right/max(length(right),1e-5);
  vP=p; vT=t; vN=aFace.xyz; vSide=aStrip.y;
  vHair=vec4(s,aCurl.z,aCurl.w,aFace.w); vMix=vec3(aMeta.x,aMeta.y,hair/radius);
  gl_Position=uVP*uM*vec4(p,1.);
}`;

const SHADE = /* glsl */ `
uniform vec3 uCam; uniform vec3 uHair; uniform vec4 uHi; uniform vec2 uRoots; uniform float uShine;
${NOISE}
// Dye fades into natural roots over the first centimetres of hair.
vec3 dyed(float mm, float along, float seed, float clump){
  float streak=uHi.w*smoothstep(.42,.86,clump)*(.18+.62*smoothstep(.0,.8,along))*(.55+.45*seed);
  vec3 c=mix(sqrt(uHair),sqrt(uHi.rgb),streak); c*=c;
  float grown=uRoots.x*(1.-smoothstep(uRoots.y*.35,uRoots.y,mm+9.*(seed-.5)));
  return mix(c,vec3(.0105,.0072,.0056),grown);
}
// Light on one hair. N is the outline of the whole mass, T the hair itself.
// A curl flashes only where it lies across the light, which draws the small
// bright arcs of coily hair.
// From further away one pixel holds many curls. 'far' then swaps the single
// direction for an even spread, or every card would light up as a flat scale.
vec3 litHair(vec3 T, vec3 N, vec3 V, vec3 pigment, float open, float seed, float gloss, float far, float spark, out vec3 reflection){
  float pale=smoothstep(.05,.55,dot(uHair,vec3(.27,.62,.11)));
  vec3 col=vec3(0.); reflection=vec3(0.);
  vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  float shine=uShine*uStudio.z*gloss;
  for(int i=0;i<3;i++){
    vec3 L=Ls[i], H=normalize(L+V);
    float facing=clamp(dot(N,L)*.62+.38,0.,1.), lit=facing*facing;
    float along=dot(T,L), th=dot(T,H)+.07*(seed-.5), tt=th-.10;
    float white=max(0.,1.-th*th), tinted=max(0.,1.-tt*tt);
    white*=white; white*=white; white*=white; white*=white; tinted*=tinted; tinted*=tinted; tinted*=tinted;
    white=mix(white,spark,far); tinted=mix(tinted,.42+.75*spark,far); along=mix(along,.58,far);
    vec3 sp=vec3(.130,.133,.140)*white*(.30+1.4*seed*seed)*shine+(pigment*.75+vec3(.0135,.0138,.0145))*tinted*(.45+.55*shine);
    reflection+=Cs[i]*sp*lit*open;
    col+=Cs[i]*(pigment*(.30+.42*sqrt(max(0.,1.-along*along)))+sp)*lit*open;
  }
  float graze=1.-clamp(abs(dot(N,V)),0.,1.); graze*=graze;
  col+=(pigment*.55+vec3(.0075,.0072,.0072))*graze*open*(.5+.5*max(0.,dot(N,L2)));
  col+=(pigment*.62+.0052)*hemi(N)*open;
  // Pale curls pass light between them, so their gaps stay warm.
  return col+pigment*pale*.10*open;
}
`;

export const COIL_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vT; in vec3 vN; in vec4 vHair; in vec3 vMix; in float vSide;
uniform float uSolid; out vec4 o;
${SHADE}
void main(){
  float s=vHair.x, seed=vHair.y, tone=vHair.z, depth=vHair.w;
  float a=(1.-smoothstep(.42,1.,abs(vSide)))*mix(.62,1.,vMix.z)*smoothstep(0.,.05,s)*(1.-smoothstep(.9,1.,s)*.7);
  if(a<.08) discard;
  if(uSolid>.5){ o=vec4(0.,0.,0.,smoothstep(.12,.45,a)); return; }
  vec3 V=normalize(uCam-vP), T=normalize(vT), N=normalize(vN);
  // A round fibre turns its lit side to the light, once it is wide enough to see.
  vec3 fibre=normalize(N-T*dot(N,T)+1e-5);
  fibre=normalize(fibre+cross(T,V)*vSide*.7*vMix.z);
  vec3 pigment=dyed(vMix.x,s,seed,fract(tone*7.3)), reflection;
  float open=mix(.5,1.,smoothstep(0.,.6,s))*tone*mix(1.,.55,depth);
  vec3 col=aces(litHair(T,normalize(N+.35*fibre),V,pigment,open,seed,1.,0.,0.,reflection));
  vec3 lit=inspectLayer(vP.x,fxA(pow(max(col,vec3(0.)),vec3(1./2.2))),N,pigment,open,reflection);
  o=vec4(partTint(lit,partHair),a);
}`;

// A card of painted curls. Fixed cards fill the mass from every side, and
// ropes turn to face the viewer and are lit as cylinders.
export const CARD_VS = FRAME + /* glsl */ `
layout(location=0) in vec4 aP0; layout(location=1) in vec4 aP1; layout(location=2) in vec4 aP2; layout(location=3) in vec4 aP3;
layout(location=4) in vec4 aN; layout(location=5) in vec4 aSide; layout(location=6) in vec4 aMeta; layout(location=7) in vec2 aStrip;
out vec3 vP; out vec3 vT; out vec3 vS; out vec3 vN; out vec2 vUV; out vec3 vRoot; out vec3 vRest; flat out vec4 vLook; flat out vec3 vCard;
void main(){
  float s=aStrip.x, q=1.-s;
  vec3 p=q*q*q*aP0.xyz+3.*q*q*s*aP1.xyz+3.*q*s*s*aP2.xyz+s*s*s*aP3.xyz;
  vec3 t=q*q*(aP1.xyz-aP0.xyz)+2.*q*s*(aP2.xyz-aP1.xyz)+s*s*(aP3.xyz-aP2.xyz);
  t=normalize(t+aN.xyz*1e-7);
  float rope=step(dot(aSide.xyz,aSide.xyz),.01), taper=step(aP0.w,0.);
  vRest=p; p+=drift(p,mix(aMeta.y,aMeta.z,s),aSide.w);
  vec3 side=aSide.xyz-t*dot(aSide.xyz,t), around=cross(t,uCam-p);
  side=normalize(mix(side,around,rope)+1e-7);
  // Braids laid on the scalp are flatter than they are wide, and can widen.
  float laid=rope*step(1e-5,aSide.x);
  side-=aN.xyz*dot(side,aN.xyz)*.56*laid;
  side*=aStrip.y*mix(abs(aP0.w),mix(abs(aP0.w),aSide.x,s),laid)*(1.-taper*.55*s*s*s);
  p+=side; vRest+=side; side=normalize(side*aStrip.y);
  vP=p; vT=t; vS=side; vN=aN.xyz;
  float mm=aP2.w+aP3.w*s;
  vRoot=vec3(mm,mix(s,clamp(mm/140.,0.,1.),rope),s);
  vUV=vec2(aStrip.y*.5+.5,aMeta.w>0.?mm*aMeta.w+aSide.w*7.:s);
  vLook=vec4(aN.w,aSide.w,aMeta.x,rope); vCard=vec3(aP1.w,taper,max(rope,step(2.,dot(aSide.xyz,aSide.xyz))));
  gl_Position=uVP*uM*vec4(p,1.);
}`;

export const CARD_FS = /* glsl */ `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec3 vP; in vec3 vT; in vec3 vS; in vec3 vN; in vec2 vUV; in vec3 vRoot; in vec3 vRest; flat in vec4 vLook; flat in vec3 vCard;
uniform sampler2DArray uCurls; uniform float uSolid; out vec4 o;
${SHADE}
void main(){
  float tone=vLook.x, seed=vLook.y, depth=vLook.z, rope=vLook.w;
  vec4 s=texture(uCurls,vec3(vUV,vCard.x),-.6);
  vec3 V=normalize(uCam-vP), S=normalize(vS), Up=normalize(vT), C=normalize(cross(S,Up));
  // Cards seen from the edge would draw a line, so they step back.
  float a=min(1.,s.a*mix(1.15,1.7,vCard.z*(1.-rope)))*mix(smoothstep(.10,.42,abs(dot(C,V))),1.,rope);
  a*=1.-vCard.y*smoothstep(.72,1.,vRoot.z+.25*(s.b-.3));
  // Neighbouring cards cover different samples, so layers build up.
  a+=(h3(vec3(gl_FragCoord.xy,seed*61.))-.5)*.22*step(.02,s.a)*(1.-a)*4.*a;
  if(a<.14) discard;
  if(uSolid>.5){ o=vec4(0.,0.,0.,smoothstep(.12,.45,a)); return; }
  vec3 texel=s.rgb/max(s.a,.004);
  vec2 dir=texel.xy*2.-1.; float high=texel.z, flat_=min(1.,dot(dir,dir));
  vec3 T=normalize(S*dir.x+Up*dir.y+C*(sqrt(1.-flat_)*(seed>.5?1.:-1.)+.02));
  vec3 N=normalize(vN);
  float across=vUV.x*2.-1.;
  vec3 tube=normalize(C*sign(dot(C,V))*sqrt(max(.05,1.-across*across))+S*across);
  N=normalize(mix(N,mix(N,tube,.72),rope));
  float far=smoothstep(.9,2.9,log2(max(1.,length(fwidth(vUV)*vec2(textureSize(uCurls,0).xy)))));
  // Loose curls glint at random. Hair with a direction keeps its band of light.
  float lined=vCard.z, spark=smoothstep(.60,.96,vn(vRest*900.+seed*3.)); spark=mix(.07+.95*spark*spark,.22,lined);
  float grain=h3(vec3(floor(vUV*vec2(23.,31.)),seed*17.));
  float open=mix(mix(.34,1.20,high*high),mix(.16,1.2,smoothstep(.12,.80,high)),rope)*tone*mix(1.,.42,depth);
  vec3 pigment=dyed(vRoot.x,vRoot.y,fract(seed*7.7),fract(seed*13.1)), reflection;
  vec3 col=aces(litHair(T,N,V,pigment,open,mix(.25+.75*fract(seed*3.7+grain*.4),.45+.25*fract(seed*3.7),rope),(.4+.8*high)*(1.-.35*lined-.25*rope),far*(1.-.72*lined),spark,reflection));
  vec3 lit=inspectLayer(vP.x,fxA(pow(max(col,vec3(0.)),vec3(1./2.2))),N,pigment,open,reflection);
  o=vec4(partTint(lit,partHair),a);
}`;

// The dense hair underneath, seen only between curls.
export const CORE_VS = FRAME + /* glsl */ `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aLook; layout(location=3) in vec4 aTip; layout(location=4) in vec4 aTube;
out vec3 vP; out vec3 vN; out vec3 vRest; out vec4 vLook; out vec4 vTube;
void main(){
  vec3 p=aP+drift(aP,aLook.z,.5);
  vP=p; vN=aN; vRest=aP; vLook=vec4(aLook.xyz,aTip.w); vTube=aTube;
  gl_Position=uVP*uM*vec4(p,1.);
}`;

export const CORE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec3 vRest; in vec4 vLook; in vec4 vTube;
out vec4 o;
${SHADE}
void main(){
  vec3 V=normalize(uCam-vP), N=normalize(vN);
  float px=length(fwidth(vRest)), detail=1.-smoothstep(.0004,.0018,px);
  float curls=vn(vRest*820.+3.*vn(vRest*260.)), clump=vn(vRest*150.);
  curls=mix(.5,curls,detail);
  vec3 pigment=dyed(vLook.y,.5,clump,.4);
  float pale=smoothstep(.05,.55,dot(uHair,vec3(.27,.62,.11)));
  float shade=(.20+.42*curls*curls+.10*clump)*vLook.x;
  vec3 col=pigment*hemi(N)*.6*shade;
  vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  for(int i=0;i<3;i++){ float f=clamp(dot(N,Ls[i])*.6+.4,0.,1.); col+=Cs[i]*(pigment*.42+.0010)*f*f*shade; }
  col+=pigment*pale*.12*shade;
  col=aces(col);
  vec3 lit=inspectLayer(vP.x,fxA(pow(max(col,vec3(0.)),vec3(1./2.2))),N,pigment,shade,vec3(0.));
  o=vec4(partTint(lit,partHair),1.);
}`;

// Close cuts: the scalp drawn again in thin layers, each keeping only the
// hairs long enough to reach it. The edge, fade and part stay sharp at any zoom.
export const CROP_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform mat4 uVP; uniform mat4 uM; uniform vec3 uShell;
out vec3 vP; out vec3 vN; out vec3 vRest; out float vH;
${SCALP}
void main(){
  vec2 grown=cropped(aP,uShell.z,0.);
  vH=(float(gl_InstanceID)+.5)/uShell.y;
  vec3 p=aP+aN*(.00012+uShell.x*vH*grown.y*grown.x);
  vP=p; vN=aN; vRest=aP; gl_Position=uVP*uM*vec4(p,1.);
}`;

export const CROP_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec3 vRest; in float vH;
uniform vec3 uShell; uniform float uSolid; uniform float uAge; out vec4 o;
${SHADE}${SCALP}
void main(){
  vec3 N=normalize(vN), V=normalize(uCam-vP);
  vec2 grown=cropped(vRest,uShell.z,(vn(vRest*700.)-.5)*.0042);
  // Hair grows out from the crown, and brushing trains it into rings around it.
  vec3 from=vRest-vec3(.006,.146,-.040), flow=normalize(from-N*dot(from,N)+1e-5);
  float ripple=0., slope=0.;
  if(uCrop.w>0.){
    float ring=length(from)*745.+(vn(vRest*36.)-.5)*6.5+(vn(vRest*120.)-.5)*2.8;
    float depth=uCrop.w*smoothstep(.010,.022,length(from))*(.25+.85*vn(vRest*85.+9.))*smoothstep(.2,.9,grown.y);
    ripple=sin(ring)*depth; slope=cos(ring)*depth;
  }
  float len=grown.y*(1.+.30*(ripple-uCrop.w*.5));
  // A brushed cut follows the waves. Otherwise the tips turn in small,
  // irregular groups. Offset each layer to break up parallel streaks.
  vec3 bend=vec3(vn(vRest*720.),vn(vRest*720.+7.),vn(vRest*720.+13.))-.5;
  vec3 q=(vRest-flow*vH*uShell.x*mix(.27,.74,uCrop.w))*2580.+bend*(.82+vH*2.)+vec3(5.4,8.5,3.1)*vH;
  vec3 cell=floor(q); float pick=h3(cell+cell.yzx*.73+cell.zxy*.38);
  float close_=1.-smoothstep(.55,1.7,length(fwidth(q)));
  vec3 in_=fract(q)-.5; float thread=1.-smoothstep(.20,.52,length(in_-N*dot(in_,N))*(.55+.75*vH));
  float reach=len*(.62+.55*pick);
  float a=grown.x*mix(smoothstep(vH-.22,vH+.18,len*.86),smoothstep(vH-.10,vH+.02,reach)*mix(1.,thread,smoothstep(.05,.3,vH)),close_);
  // Thin the layers one follicle at a time. With just alpha-to-coverage,
  // the first covered sample would leave a visible step across the fade.
  float density=grown.x*grown.y;
  a*=grown.x*smoothstep(.27,.91,grown.y)*smoothstep(pick-.22,pick+.18,density*density);
  // Seen side on, short hairs overlap and hide the page behind them.
  float side=1.-abs(dot(N,V)); a=mix(a,1.-pow(1.-min(a,.999),3.5),side*side*grown.x*grown.y);
  if(a<.12) discard;
  if(uSolid>.5){ o=vec4(0.,0.,0.,smoothstep(.12,.45,a)); return; }
  vec3 lean=vec3(h3(cell+3.1),h3(cell+5.7),h3(cell+9.2))-.5;
  vec3 T=normalize(flow*(.75-.25*ripple)+N*(.50+.55*slope)+lean*.9*mix(.35,1.,close_)*(1.-.6*uCrop.w));
  vec3 shape=normalize(N-flow*slope*.55);
  // Gray (uHi.w 1) starts at the temples and stays sparse on top. Spread evenly, it
  // turns the whole cut flat gray from a few steps back. Dye (2) lightens the top instead.
  float top=smoothstep(.055,.115,vRest.y), temple=smoothstep(.045,.07,abs(vRest.x)/uTempleScale)*(1.-top), dye=step(1.5,uHi.w);
  float gray=(.03+.36*uAge*uAge)*(.10+.90*temple)*(.35+1.3*vn(vRest*70.));
  float salt=min(uHi.w,1.)*mix(gray,.02+.15*top,dye);
  vec3 pigment=mix(uHair,uHi.rgb,mix(salt*mix(.30,.45,dye),step(1.-salt,fract(pick*7.3))*.70,close_)), reflection;
  float open=mix(.42,1.12,vH)*mix(.86,.72+.55*pick,close_)*(1.+.50*ripple)*mix(.75,1.,grown.y);
  // Clipped ends catch much less of the studio light than long strands.
  vec3 color=litHair(T,shape,V,pigment,open,.2+.7*pick,.17+.19*uCrop.w,.35*(1.-close_),.12,reflection);
  vec3 col=aces(color-reflection*(.44-.31*uCrop.w));
  vec3 lit=inspectLayer(vP.x,fxA(pow(max(col,vec3(0.)),vec3(1./2.2))),N,pigment,open,reflection);
  o=vec4(partTint(lit,partHair),a);
}`;
