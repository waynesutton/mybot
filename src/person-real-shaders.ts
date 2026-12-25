import { CHEEK_AIR } from "./person-cheek-shader";
import { SHIRT_CUT, SHIRT_DETAIL } from "./person-shirt";
import { ALLOY_FACE } from "./alloy-shaders";
import { PARTS_GLSL } from "./parts";
import { LIP_GLSL } from "./person-lip-shader";
import { MOUTH_GLSL } from "./person-mouth-shader";
import { RIM_GLSL } from "./person-rim";
// 1.25.5 Realistic Person shaders, ported from the /workspace/broski-person-real pass-2 preview (raw WebGL2, our own code).
export const NOISE = /* glsl */ `
${PARTS_GLSL}
float h3(vec3 p){p=fract(p*0.3183099+vec3(0.1,0.2,0.3));p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=0.5,s=0.0;for(int i=0;i<3;i++){s+=a*vn(p);p*=2.03;a*=0.5;}return s/0.875;}
vec3 aces(vec3 x){const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14;return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0);}
float D_GGX(float nh,float r){float a=r*r;float a2=a*a;float d=nh*nh*(a2-1.0)+1.0;return a2/(3.14159*d*d);}
float V_SM(float nl,float nv,float r){float a=r*r;float k=a*0.5;return 0.25/((nl*(1.0-k)+k)*(nv*(1.0-k)+k));}
uniform vec3 L0; const vec3 C0=vec3(2.67,2.58,2.53);
uniform vec3 L1; const vec3 C1=vec3(0.55,0.58,0.68);
uniform vec3 L2; const vec3 C2=vec3(1.17,1.37,1.64);
// Fill, key warmth, highlight gain, skin scattering. Identity when switched off.
uniform vec4 uStudio;
vec3 keyTint(){return 1.+uStudio.y*vec3(.29,.015,-.36);}
uniform vec4 uTint; uniform float uDim; uniform vec3 uUp;
// Reveal the actual inputs to each material across the moving head.
uniform vec3 uLayers; // previous, selected, object-space sweep edge
float reveal(float x){return 1.-smoothstep(uLayers.z-.004,uLayers.z+.004,x);}
vec3 pass(float id,vec3 lit,vec3 n,vec3 pigment,float shadow,vec3 reflection){
  if(id==1.)return vec3(.034,.105,.12)+.14*max(dot(n,L0),0.);
  if(id==2.)return .5+.5*n;
  if(id==3.)return pow(clamp(pigment,0.,1.),vec3(1./2.2));
  if(id==4.)return vec3(clamp(shadow,0.,1.));
  if(id==5.)return pow(aces(3.*max(reflection,vec3(0.))),vec3(1./2.2));
  return lit;
}
vec3 inspectLayer(float x,vec3 lit,vec3 n,vec3 pigment,float shadow,vec3 reflection){
  if(uLayers.x==0. && uLayers.y==0.)return lit;
  float k=reveal(x);
  return mix(pass(uLayers.x,lit,n,pigment,shadow,reflection),pass(uLayers.y,lit,n,pigment,shadow,reflection),k)
     +vec3(.19,.57,.43)*(4.*k*(1.-k));
}
vec3 fxA(vec3 c){ c=mix(c,c*uTint.rgb*1.6+uTint.rgb*0.12,uTint.w*0.65); return c*uDim; }
vec3 hemi(vec3 n){ n.y=dot(n,uUp); return mix(vec3(0.15,0.125,0.11),vec3(0.36,0.39,0.44),n.y*0.5+0.5)*uStudio.x;}
`;

// Where hair grows, shared by the painted scalp and close-cropped cuts.
// The TypeScript twin is hairEdge() in person-groom.ts.
export const SCALP = /* glsl */ `
uniform vec3 uEye; uniform float uTempleScale;
// Line-up sharpness, fade height in metres, parting and 360 waves.
uniform vec4 uCrop;
// Blend the arch around each ear into the neckline. The line-up controls only the front.
float edgeMin(float a, float b, float w) { float s=max(0.,w-abs(a-b)); return min(a,b)-s*s/(4.*w); }
float hairEdge(vec3 p){
  float x=abs(p.x)/uTempleScale, h=p.y-uEye.y, z=p.z;
  float behind=smoothstep(-.002,.018,-z);
  float arch=length(vec2(z+.012,max(0.,h+.011)*1.25))-.032-.007*smoothstep(.0,.054,-h-.011);
  float side=edgeMin(arch,mix(h+.013,p.y+.052,behind),.008+.019*behind);
  float brow=h-.062-.005*smoothstep(0.,.022,x)+.020*smoothstep(.025,.066,x);
  float top=h-.060+.004*smoothstep(.020,.050,x);
  float temple=min(.036+.021*smoothstep(.004,.036,h)-z,h+.010);
  float natural=max(brow,min(.033+.021*smoothstep(-.008,.047,h)-z,h+.012));
  float front=mix(natural,max(top,temple),uCrop.x);
  return mix(side,front,smoothstep(.024,.041,z))+.0015*(1.-smoothstep(.024,.061,z));
}
// x is coverage and y the share of the full length left by the fade.
vec2 cropped(vec3 p, float kind, float jitter){
  float side=1.-smoothstep(.012,.046,p.z);
  float soft=mix(mix(.006,.0012,uCrop.x),.016,side);
  float cover=smoothstep(-.27*soft,1.10*soft,hairEdge(p)+jitter*(1.-.85*uCrop.x*(1.-side)));
  float len=1.;
  if(kind>2.5 && kind<4.5){
    bool coils=kind>3.5;
    float start=uEye.y+(coils?.018:.005)+uCrop.y-.029*smoothstep(.016,.104,-p.z);
    len=smoothstep(start-.004,start+(coils?.036:.050),p.y+jitter*.6);
  }
  // A shaved part runs back from the hairline.
  if(uCrop.z>.5){
    float line=uCrop.z>2.5 ? .0006*sin(p.z*90.) : (uCrop.z<1.5?-1.:1.)*(.036-.03*max(0.,.05-p.z)+.0008*sin(p.z*110.));
    cover*=1.-(1.-smoothstep(.0008,.0017,abs(p.x-line)))*smoothstep(-.012,.0,p.z)*smoothstep(uEye.y+.02,uEye.y+.05,p.y);
  }
  return vec2(cover,len);
}
`;

export const SKIN_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aZ0; layout(location=3) in vec4 aZ1; layout(location=4) in vec4 aZ2;
layout(location=5) in vec3 aJ; layout(location=6) in vec3 aBL; layout(location=7) in vec3 aBR; layout(location=8) in vec3 aS; layout(location=9) in vec3 aU;
layout(location=10) in vec3 aQ; layout(location=11) in vec3 aWL; layout(location=12) in vec3 aWR; layout(location=13) in vec3 aD; layout(location=14) in vec3 aF; layout(location=15) in vec3 aK;
uniform vec4 uAng; uniform vec4 uFeat;   // 1.25.12 anger: x brow pulled down and in, y lips pressed; feat: eye x, eye y, mouth y
uniform vec4 uExpr2; uniform vec2 uExpr3; uniform vec4 uSide1; uniform vec4 uSide2; uniform float uLX;   // 1.25.13 one-sided smile, frown, brow down and squint (factors per side, 1 = symmetric)   // 1.25.10: squint, wide+outer brow L/R, brow down; frown, pucker
${SHIRT_CUT}
uniform mat4 uVP; uniform mat4 uM; uniform mat4 uMb; uniform vec4 uExpr; uniform float uBrowUp; uniform float uSize;
uniform float uAlloy; uniform vec4 uMouth; uniform vec3 uCam;
uniform vec4 uSpeech;
uniform vec2 uRound; uniform float uGather;
uniform vec3 uMouthMove;
uniform vec4 uLipPull;   // speech: upper lip lift left and right, lower lip drop left and right
uniform float uApart;
uniform vec3 uSmileFit;   // width and curve, -1..1; Broad
uniform vec4 uTeeth; uniform vec4 uBite;   // as in person-teeth-shader.ts
${CHEEK_AIR}uniform vec4 uMidface; // lateral travel, tip lift, flare, upper lip lift for a bite
uniform vec4 uBreath;   // chest expand, shoulder heave, nostril flare, cheek draw
out vec2 vLipUV; out vec3 vNeutral; out vec3 vAction; out vec3 vGrain; out vec3 vRest; out vec3 vP; out vec3 vN; out vec4 vZ0; out vec4 vZ1; out vec4 vZ2;
uniform highp sampler2DArray uNormals;
uniform vec3 uFur;   // skin or beard length setting, longest hair in metres, scalp curl
uniform vec3 uBeard;   // curl and fullness, 0..1; size of a pixel at unit distance
out vec2 vBeard;
vec3 tilt(int shape, float weight){
  if(weight<0.001) return vec3(0.);
  int w=textureSize(uNormals,0).x;
  return texelFetch(uNormals,ivec3(gl_VertexID%w,gl_VertexID/w,shape),0).xyz*weight;
}
void main(){float sd=smoothstep(-0.008,0.008,aP.x*uLX); vec4 s1=mix(uSide1.yyww,uSide1.xxzz,sd); vec4 s2=mix(uSide2.yyww,uSide2.xxzz,sd);
vec3 p=aP+aJ*uExpr.x+aBL*uExpr.y+aBR*uExpr.z+aS*uExpr.w*s1.x+aU*uBrowUp+aQ*uExpr2.x*s2.z+aWL*uExpr2.y+aWR*uExpr2.z+aD*uExpr2.w*s2.x+aF*uExpr3.x*s1.z+aK*uExpr3.y; 
 { float T=uAng.x, Pr=uAng.y, ax=abs(p.x); float fr=smoothstep(0.0,0.03,p.z);
   // The rig already pulls the brows down. Gather only the soft tissue
   // above the inner eye. Preserve the nose bridge under the frame.
   float bandY=smoothstep(uFeat.y+0.008,uFeat.y+0.027,p.y)*(1.0-smoothstep(uFeat.y+0.038,uFeat.y+0.066,p.y));
   float inn=1.0-smoothstep(0.0,uFeat.x+0.035,ax);
   float bz=T*s2.x*fr*bandY*smoothstep(0.003,0.015,ax)*(1.0-smoothstep(uFeat.x+0.012,uFeat.x+0.032,ax));
   p.y-=bz*(0.0008+0.0026*inn); p.x*=1.0-bz*0.055*inn; p.z+=bz*0.0007*inn;
   float lw=smoothstep(0.1,0.6,aZ0.x); p.x*=1.+(uAng.z*.09+.053*T)*lw;
   // Gather the lips toward the seam without flattening the full vermilion.
   p.y+=(uFeat.z-p.y)*Pr*.45*lw; p.z-=Pr*.0013*lw;
   p.y-=T*.0014*lw*smoothstep(.009,.024,ax);
   float cb=Pr*fr*smoothstep(uFeat.z-0.065,uFeat.z-0.03,p.y)*(1.0-smoothstep(uFeat.z-0.03,uFeat.z-0.012,p.y))*(1.0-smoothstep(0.0,0.045,ax)); p.y+=cb*0.005; }
 // The neutral jaw mesh leaves a narrow opening. Bring the two inner
 // rims into contact at rest and release them as the jaw opens.
 float lipBand = smoothstep(0.04,0.24,aZ0.x)*(1.-smoothstep(0.017,0.026,abs(aP.x)));
 float lower = smoothstep(0.008,0.023,-aJ.y);
 // Lips resting apart open in the middle and stay together at the sides.
 float together=uApart*smoothstep(.0035,.0165,abs(aP.x))*(1.-smoothstep(.026,.044,abs(aP.x)))*(1.-smoothstep(.004,.022,abs(aP.y-uMouth.x)));
 p-=aJ*uExpr.x*together;
 p.y += (lower-0.5)*0.00145*lipBand*(1.-smoothstep(0.0,0.095,uExpr.x*(1.-together)));
 // The scanned pucker already pushes the mouth forward roughly 10 mm.
 // Keep the lip pads rounded instead of doubling the forward displacement.
 vec2 lipDist=abs(aP.xy-vec2(0.,uMouth.x));
 float muscle=(1.-smoothstep(.025,.046,lipDist.x))*(1.-smoothstep(.011,.027,lipDist.y))*smoothstep(.039,.072,aP.z);
 float cornerW=smoothstep(.004,.023,lipDist.x);
 float seal=uRound.x*muscle, funnel=uRound.y*muscle;
 float roundness=seal+funnel;
 p-=aK*(.206*seal+.285*funnel);
 p.z+=.0017*roundness*(1.-cornerW);
 p.x*=1.-.075*roundness;
 float mid=uMouth.x-uExpr.x*.015;
 // Round the aperture by closing the sides first. The lower lip rolls
 // up as the upper lip covers the incisors. Keep the chin independent.
 float ring=smoothstep(.006,.016,lipDist.x);
 float tuck=funnel*(1.-smoothstep(.002,.016,lipDist.y));
 // Move the entire lip before rolling the moist inner edge over it.
 // This keeps the coloured border from stretching into a vertical band.
 p.y+=funnel*((mid-p.y)*(.22+.10*ring)-.0009);
 p.y-=tuck*.001*(1.-lower);
 p.y+=tuck*(mid-p.y)*.74*ring;
 p.x*=1.-funnel*(.145+.02*ring);
 p.y+=seal*(lower-.5)*.00125*lipBand;
 p.y+=seal*(uMouth.x-p.y)*(.12+.17*cornerW);
 // A closed kiss contracts both lip pads. The central seam stays sealed
 // while the pads turn out. A pout rolls only the lower pad forward.
 float centre=1.-smoothstep(.004,.026,lipDist.x);
 float padRoll=1.-smoothstep(.006,.020,lipDist.y);
 p.z+=seal*(.0034*centre+.0008)*padRoll;
 p.x*=1.-.105*seal;
 float pout=uMouthMove.z*muscle*lower*centre*padRoll;
 p.z+=(.009-.003*seal)*pout;
 // Carry the upper seam a little as the lower lip presses against it.
 p.y+=.0033*pout+.0016*(1.-lower)*uMouthMove.z*centre*padRoll*muscle;
 p.z-=.0013*pout*smoothstep(.006,.013,lipDist.y);
 p.x*=1.-.075*pout;
 // The Pucker action gathers both lips into a short, tall cushion around a
 // small gap. Copy face and speech never set it.
 float gather=uGather*muscle, gatherSide=smoothstep(.003,.019,lipDist.x);
 if(gather>0.){
   float pad=smoothstep(.0008,.007,lipDist.y)*(1.-smoothstep(.012,.026,lipDist.y));
   float up=1.-2.*lower;
   // Fill out the sides. Extra height in the middle alone draws a point.
   float flank=exp(-pow((lipDist.x-.0125)/.0072,2.));
   p.x*=1.-gather*(.10+.07*gatherSide);
   p.y+=gather*up*(pad*mix(.0026*(1.-.6*gatherSide)+.0016*flank,.0019*(1.-gatherSide)+.0027*flank,lower)+.0011*lipBand*(1.-smoothstep(.0012,.0052,lipDist.x)));
   p.z+=gather*(.0052*(1.-gatherSide)+.0012)*(1.-smoothstep(.009,.027,lipDist.y));
 }
 // Air rounds each cheek between the corner of the mouth and the jaw. A
 // little of it gets behind the lips.
 float air=cheekSide(aP)*(1.-uAlloy);
 vec2 airAt=cheekAt(aP);
 // The corners of the mouth stay anchored, which folds the skin beside them.
 float bulge=air*cheekSpan(airAt)*smoothstep(.019,.037,abs(aP.x));
 if(air>0.){
   p+=cheekOut(aP)*CHEEK.z*bulge;
   p.z+=.0026*air*muscle*smoothstep(.004,.012,lipDist.y);
 }
 // For F and V the lower lip turns inward towards the upper incisors.
 float bite=uSpeech.z*lower*lipBand;
 p.y+=.00145*bite;
 p.z-=.0022*bite;
 // The front teeth catch one side. Keep the other pad full as it
 // falls away, so the outline reads at portrait size with a still jaw.
 float hold=uMidface.w*muscle*padRoll;
 float contact=1.-smoothstep(.004,.021,abs(aP.x+.008));
 float freePad=1.-smoothstep(.0018,.018,abs(aP.x-.0095));
 float rollEdge=smoothstep(.0006,.0075,lipDist.y);
 float expose=1.-smoothstep(.005,.025,abs(aP.x+.002));
 p.y+=hold*mix(.00645*expose-.0017*freePad,contact*(.0003+.00525*rollEdge)-(.00555-.00135*rollEdge)*freePad,lower);
 p.z+=hold*lower*(.002*freePad-.006*contact);
 p.x+=.0018*hold*lower*expose;
 // Speech lifts the upper lip off the teeth and drops the lower one without
 // the jaw. Each side pulls hardest just off the middle. The corners stay put.
 vec2 part=mix(uLipPull.yw,uLipPull.xz,sd)*muscle*(1.-smoothstep(.009,.025,lipDist.x))*(1.-.6*min(1.,funnel));
 float beside=.84+.16*smoothstep(.001,.008,lipDist.x);
 p.y+=mix(.0030*part.x*beside,-.0027*part.y,lower);
 // The rim turns out a little as it leaves the teeth.
 p.z+=.0009*mix(part.x,part.y,lower)*padRoll;
 // Give a sad pout a full lower pad and move both corners down together.
 float sulk=uMouthMove.z*uExpr3.x*muscle*padRoll;
 p.x*=1.-.125*sulk;
 p.y-=sulk*(.001*cornerW+.00165*centre+.003*lower*centre*smoothstep(.001,.009,lipDist.y));
 p.z+=.002*sulk*lower*centre;
 // Couple cheek pads and upper lip to the expression, independently on each side.
 float smile=uExpr.w*s1.x, squeeze=uExpr2.x*s2.z;
 // The scan already lifts each corner almost a centimetre. Ease that
 // motion into the cheek and keep the outer edges of the lips together.
 float smileBand=smile*muscle;
 // Lips that stay together turn up less, or the corners run into points.
 float sealed=(1.-uAlloy)*(1.-smoothstep(.02,.10,uExpr.x));
 p.y-=(.3+.2*sealed)*aS.y*smileBand;
 p.y+=smileBand*(uMouth.x-aP.y)*.155;
 // The scanned cheek steps back almost 3 mm along a line towards the ear.
 // Ease that step so the only fold runs from the nose to the corner.
 float calm=(1.-uAlloy)*smoothstep(.027,.037,lipDist.x)*smoothstep(.0,.008,aP.y-uMouth.x+.006);
 p.z-=.62*aS.z*smile*calm;
 float grin=smoothstep(.37,.85,smile)*smoothstep(.012,.075,uExpr.x);
 float cornerSeal=smoothstep(.011,.023,lipDist.x)*muscle;
 // Lift the inner rim with the visible lip. Weighting this by lip colour
 // alone leaves the unpigmented edge hanging in front of the incisors.
 float upperRim=muscle*(1.-smoothstep(.003,.010,lipDist.y))*(1.-smoothstep(.012,.023,lipDist.x));
 p.y+=grin*(.00175*upperRim*(1.-lower)+.0024*cornerSeal*(lower-.5));
 // Sweep both lip rims up the cheek. Lift the red border with the upper
 // rim so the bow keeps its volume as the corners stretch outwards.
 float openSmile=grin*(1.-uAlloy)*(1.-min(1.,roundness));
 float roll=openSmile*muscle*(1.-smoothstep(.008,.021,lipDist.y));
 float sweep=smoothstep(.009,.026,lipDist.x);
 float bow=smoothstep(.001,.007,aP.y-uMouth.x);
 float upperPad=.00165+.00115*cornerSeal+.00125*bow;
 float lowerPad=.0006*centre-.00045*sweep;
 p.y+=roll*(.0012*sweep+mix(upperPad,lowerPad,lower));
 p.z+=roll*(1.-sweep)*(.0009+.0011*(1.-lower));
 // A grin tightens the lower lip across the teeth. Its sides drop into a
 // wide arc while the middle rises to meet the edges of the incisors.
 float across=lipDist.x/(.024*uMouth.w);
 float hip=exp(-pow((across-.60)*2.7,2.));
 p.y+=roll*lower*(.0007*exp(-pow(across*2.3,2.))-.0006*hip);
 // In a real smile the corners end about 3 mm above the middle of the upper
 // lip, whose edge hangs in a soft curve over the gums. The lower lip rests
 // against the biting edges and follows their arc, so no dark gap shows.
 float reach=min(across,1.2), ends=smoothstep(.84,1.02,reach);
 float open_=openSmile*muscle, shut=(1.-uAlloy)*smile*sealed*muscle*(1.-min(1.,roundness));
 float drape=mix(.0010,-.0006,bow)*(1.-smoothstep(.0,1.,reach));
 float level=.0012*smoothstep(.25,1.,reach);
 // Millimeters from the seam to the edges of the front teeth.
 float bite_=3.70+uTeeth.x*(uTeeth.x<0.?1.05:.50)+uBite.x*(uBite.x<0.?2.20:1.25);
 float cradle=.0021+.001*clamp(bite_-3.7,-2.2,1.4)+.0004*exp(-pow((reach-.60)*4.,2.))+.0017*exp(-pow((reach-.90)*4.6,2.));
 // The red of the lower lip stays full, deepest in the middle of the bend.
 cradle+=.0013*smoothstep(.003,.010,lipDist.y)*exp(-pow(reach*1.75,2.));
 cradle+=.0013*smoothstep(.5,1.,uBite.w);
 p.y-=open_*mix(drape+level,mix(cradle,level,ends),lower);
 p.y+=open_*.0010*uSmileFit.z*(1.-lower)*(1.-.6*ends);
 p.y-=shut*.0013*pow(reach,1.7);
 p.y+=(open_+.6*shut)*.0021*uSmileFit.y*reach*reach;
 p.x+=sign(aP.x)*(open_+.6*shut)*.0021*uSmileFit.x*smoothstep(.15,1.,reach);
 float sneer=mix(uFeat.w,uAng.w,sd);
 float forward=smoothstep(0.035,0.08,aP.z);
 // Widen and soften the People cheek apple so smiles warm the midface without dark under-cheek shadows.
 vec2 cheekCenter = uAlloy > .5 ? vec2(0.041, 0.001) : vec2(0.043, 0.005);
 vec2 cheekRad = uAlloy > .5 ? vec2(0.023, 0.019) : vec2(0.030, 0.025);
 vec2 cheekDelta=(vec2(abs(aP.x),aP.y)-cheekCenter)/cheekRad;
 float pad=exp(-dot(cheekDelta,cheekDelta))*forward;
 // The cheek engages before the corners reach their widest position.
 float cheekSmile=smile+.28*smile*(1.-smile)*(1.-uAlloy);
 float lift=uAlloy > .5 ? (cheekSmile*.005+squeeze*.0018) : (cheekSmile*.0033+squeeze*.0010);
 float swell=uAlloy > .5 ? (cheekSmile*.0035+squeeze*.0014) : (cheekSmile*.0022+squeeze*.0008);
 p.y+=pad*lift;
 p.z+=pad*swell;
 // A smile shortens the distance between the mouth corner and cheek.
 // Carry the corner sideways and let the lower eyelid rise with it.
 vec2 corner=(vec2(abs(aP.x),aP.y)-vec2(.023,uMouth.x))/vec2(.015,.012);
 float pull=exp(-dot(corner,corner))*forward*smile*(1.-uExpr3.y);
 p.x+=sign(aP.x)*(uAlloy > .5 ? 0.00075 : 0.00050)*pull;
 p.y+=0.00025*pull;
 float lowerLid=1.-smoothstep(uFeat.y-.004,uFeat.y,aP.y);
 float blinkSide=uAlloy>.5 ? uExpr.y+uExpr.z : mix(uExpr.z,uExpr.y,sd);
 p.y+=(uAlloy > .5 ? 0.0009 : 0.0022)*cheekSmile*lowerLid*aZ0.y*(1.-min(1.,blinkSide));
 vec2 wing=(vec2(abs(aP.x),aP.y)-vec2(0.012,-0.012))/vec2(0.012,0.016);
 p.y+=0.0035*sneer*forward*exp(-dot(wing,wing));
 if(uAlloy<.5){
   // Keep the bridge still. A rounded vowel draws the tip down slightly,
   // while a smile spreads the nostrils and a sneer lifts one upper lip.
   float ax=abs(aP.x);
   float tip=smoothstep(.092,.104,aP.z)*(1.-smoothstep(.006,.015,ax))
      *smoothstep(-.023,-.013,aP.y)*(1.-smoothstep(-.004,.012,aP.y));
   float ala=exp(-dot(wing,wing))*smoothstep(.078,.093,aP.z)*smoothstep(.005,.013,ax);
   float dip=.00078*uRound.y+.00048*uRound.x+.00052*uExpr.x;
   p.x+=.0024*tip*uMidface.x+sign(aP.x)*ala*(.00135*max(smile,uMidface.z)+.00052*sneer);
   p.y+=tip*(.0028*uMidface.y-dip)+ala*(.00064*smile+.00048*uAng.z);
   p.y+=.0023*sneer*muscle*(1.-lower)*smoothstep(.002,.011,ax)*(1.-smoothstep(.016,.026,ax));
 }
 // Nasal alar flare ahead of inspiratory peak, plus subtle cheek draw on deeper inhales.
 if(uAlloy<.5 && uBreath.z>.001){
   float ax=abs(aP.x);
   float frontN=smoothstep(.074,.094,aP.z);
   float alar=smoothstep(.0085,.0145,ax)*(1.-smoothstep(.0185,.0265,ax))
     *exp(-pow((aP.y+.0115)/.0062,2.))*frontN;
   p.x+=sign(aP.x)*.0025*uBreath.z*alar;
   p.y+=.0009*uBreath.z*alar;
   p.z+=.0010*uBreath.z*alar;
 }
 if(uAlloy<.5 && uBreath.w>.001 && air<1.){
   vec2 hollow=(vec2(abs(aP.x),aP.y)-vec2(.044,-.032))/vec2(.024,.024);
   float hw=exp(-dot(hollow,hollow))*smoothstep(.02,.07,aP.z);
   hw*=1.-air;
   p.x-=sign(aP.x)*.0009*uBreath.w*hw;
   p.z-=.0008*uBreath.w*hw;
 }
 // Keep the android's bridge rigid when a human sneer or scream pulls
 // at the sides of the nose. Release the shell at the moving lip rims.
 float rigid=0.;
 if(uAlloy>.5){
   rigid=(1.-smoothstep(.011,.028,abs(aP.x)))*smoothstep(-.035,-.018,aP.y)
     *(1.-smoothstep(.001,.019,aP.y))*forward;
   p=mix(p,aP,rigid);
 }
 // Only the fan center moves here. Its perimeter uses the exact lip vertices.
 if(aZ2.w>0.5) p=vec3(0.,uMouth.x-0.014*uMouth.z,uMouth.y-0.012-0.013*uMouth.z);
 // Slide soft tissue around the dental arch. Carry the corners into the
 // cheeks and the jaw into the chin without translating the entire head.
 float chinW=smoothstep(.024,.069,aP.z)*(1.-smoothstep(.029,.071,lipDist.x))
             *smoothstep(-.008,.028,uMouth.x-aP.y)*(1.-smoothstep(.054,.090,lipDist.y));
 float shift=.009*uMouthMove.x*muscle+.0055*uMouthMove.y*max(chinW,lower*muscle);
 p.z-=shift*(p.x+.5*shift)*12.;
 p.x+=shift;
 // Close the two rigid lip edges along a single curve. Fade into the
 // articulated jaw for speech, kisses and open expressions.
 if(uAlloy>.5 && aZ2.w<.5){
   float closed=(1.-smoothstep(.006,.105,uExpr.x))*(1.-smoothstep(.0,.4,roundness));
   float flex=smoothstep(.001,.028,lipDist.x);
   float arc=smile*.0068-uExpr3.x*s1.z*.0051-uAng.x*.0012;
   float relief=smoothstep(.002,.016,lipDist.y);
   float seam=uMouth.x+.001-.00038*smoothstep(.005,.024,lipDist.x);
   p.y=mix(p.y,mix(seam,aP.y,.68)+flex*arc,closed*muscle*(1.-relief));
 }
 // Millimetres from the seam of the unsculpted head. Unlike the
 // expression weights these coordinates do not fade at the corners.
 vLipUV=vec2(0.); vNeutral=vec3(0.);
 if(uFur.x==0. && uAlloy<.5 && aZ2.w<.5){
   vNeutral=tilt(textureSize(uNormals,0).z-1,1.)*1000.;
   vLipUV=vNeutral.xy+vec2(0.,39.3);
   // Both rims dip together under the centre of the bow at rest.
   vec2 padUV=vLipUV/vec2(6.35,4.6);
   p.y-=.00072*exp(-dot(padUV,padUV))*muscle*(1.-smoothstep(.02,.26,uExpr.x));
 }
 vAction=vec3(smile,squeeze,sneer);
 vRest=aP;vP=p;vN=aN;
 // Pores travel with the closing lid. Its folded skin would smear them.
 vGrain=aP+aBL*uExpr.y+aBR*uExpr.z;
vZ0=aZ0;vZ1=aZ1;vZ2=aZ2;
 // Match the surface response to each independently animated side.
 if(uFur.x==0. && aP.z>0. && aP.y>-.115){
   float smileTilt = uAlloy > .5 ? 1.0 : 0.68;
   vec3 dn=tilt(0,uExpr.x)+tilt(1,uExpr.y)+tilt(2,uExpr.z)+tilt(3,smile*smileTilt*(1.-.62*calm))+tilt(4,uBrowUp)
     +tilt(5,squeeze)+tilt(6,uExpr2.y)+tilt(7,uExpr2.z)+tilt(8,uExpr2.w*s2.x)
     +tilt(9,uExpr3.x*s1.z)+tilt(10,uExpr3.y);
   vec2 grad=2.*pad*cheekDelta*vec2(sign(aP.x)/cheekRad.x,1./cheekRad.y)*(uAlloy > .5 ? 1.0 : 0.40);
   vN=normalize(aN+(1.-rigid)*(dn*0.86+vec3(grad*(aN.y*lift+aN.z*swell),0.)));
   if(air>0.){
     vec3 out_=cheekOut(aP), around=vec3(out_.z,0.,-out_.x)*sign(aP.x);
     float ry=airAt.y>0.?.027:.023;
     // Slope of the swelling around the head and up the face.
     vN=normalize(vN+2.*CHEEK.z*bulge*(around*airAt.x/(.3136*max(length(aP.xz-vec2(0.,CHEEK.y)),.03))+vec3(0.,airAt.y/(ry*ry),0.)));
   }
   if(gather>0.){
     vec2 dome=vec2(lipDist.x/.013,lipDist.y/.012);
     dome*=exp(-.5*dot(dome,dome));
     vN=normalize(vN+gather*vec3(sign(aP.x)*.62*dome.x,(1.-2.*lower)*.50*dome.y,0.));
   }
 }
 // Rest-space weights keep speech from moving the join. Lock the jaw
 // to the skull and start the blend just above the knit collar.
 float collar=-0.118-0.018*smoothstep(0.0,0.06,aP.z)+0.01*smoothstep(0.03,0.09,abs(aP.x));
 float neck=smoothstep(collar+0.003,-0.028,aP.y);
 float jaw=smoothstep(0.016,0.048,aP.z)*smoothstep(-0.11,-0.086,aP.y);
 float head=uAlloy>.5 ? 1. : max(neck,jaw);
 // Grow the strip in the same moving frame as its root. Neighbours share a
 // bend, while short undergrowth and a few loose tips break up the contour.
 float density=max(0.,-aZ2.w);
 vBeard=vec2(density,uFur.x);
 vZ2.w=max(0.,aZ2.w);
 if(uFur.x>0.){
   float t=aZ1.x, side=aZ1.y, r=aZ2.x, lengthSeed=aZ2.y, phase=aZ2.z*6.283;
   bool scalp=aZ0.z>0., moustache=aZ0.w>0.;
   vec3 n=normalize(aN);
   float group=sin(aP.x*810.+aP.y*189.+4.*sin(aP.z*381.+aP.x*87.));
   float loose=fract(r*31.7+aZ2.z*7.3), stray=step(.93,loose);
   float spread=(r-.5)*(.35+.39*step(.94,lengthSeed))+.10*group;
   // Thin a patchy beard in clumps, so gaps look grown rather than sprayed.
   float kept=1.;
   if(!scalp){
     spread+=(aZ2.z-.5)*(.34+1.10*uBeard.x+.6*stray);
     float clump=.5+.5*sin(aP.x*390.+3.*sin(aP.y*310.))*sin(aP.y*353.+2.*sin(aP.z*290.));
     kept=step(mix(loose,clump,.42*(1.-uBeard.y)),.30+.72*uBeard.y);
   }
   float len;
   vec3 flow, arc=vec3(0.);
   if(moustache){
     // Short beneath the nose. The lower rows sweep around the lip
     // towards the corners, with a soft part at the centre.
     float row=aZ0.w-1., wing=clamp(aP.x*136.,-1.,1.);
     float sweep=wing*(1.12-.62*row);
     flow=vec3(sweep+spread*.68,-.56-.28*row,.13)+.24*n;
     arc=vec3(-.20*wing,.15,0.);
     len=mix(.0030,.0128,uFur.x-1.)*(1.-.46*row);
   }else if(scalp){
     // Short hairs sweep back around the temples and lift away from
     // the skin before joining the longer sections above the ears.
     float temple=smoothstep(.035,.072,abs(aP.x));
     float sideburn=temple*(1.-smoothstep(.028,.067,aP.y));
     vec3 up=vec3(spread+.12+.24*group+sign(aP.x)*.31*temple,1.-.47*temple,-.32-.53*temple);
     up=mix(up,vec3(spread,.95,-.19+.23*group),sideburn);
     flow=up-n*dot(up,n)+.14*n;
     arc=vec3(temple*sign(aP.x)*.13,-.23*temple,.16*group)+.13*n;
     len=aZ0.z>1.5 ? .007+.002*temple-.003*sideburn : .0026;
   }else{
     // Comb diagonal groups along the cheek plane, then let them
     // hang more vertically as they reach the underside of the chin.
     float chin=-aZ0.w;
     float lateral=clamp(aP.x*19.,-1.,1.);
     vec3 down=vec3(-.49*lateral+spread,-1.,.43*abs(lateral));
     flow=down-n*dot(down,n)+.34*n;
     flow=mix(flow,vec3(spread-.13*lateral,-1.,.34+.22*n.z),chin);
     arc=vec3(-.25*lateral,.06,.14+.11*group);
     len=uFur.y*chin;
   }
   float trim=.66+.31*lengthSeed+.047*group;
   len*=mix(.24,1.,sqrt(density))*mix(.18+.72*lengthSeed,trim,smoothstep(.06,.32,lengthSeed));
   len*=kept*(1.+.22*stray*float(!scalp));
   vec3 dir=normalize(flow);
   vec3 across=normalize(cross(dir,n)+vec3(.0001,0.,.0001));
   vec3 bow=.18*n+arc;
   vec3 root=p, tangent=dir;
   // Coarse hair coils as it grows. Tilt the coil towards the skin, or it
   // reads as a flat wave from the front, and unwind it at the root.
   float curl=scalp ? uFur.z*(.76+.47*loose) : uBeard.x*(.50+.75*loose);
   if(scalp) len*=1.-.40*uFur.z;
   float turns=min(2.1,len/mix(.018,.0036,min(1.,curl)));
   float coil=min(.00150,.30*len)*curl*(.55+.8*aZ2.z);
   vec3 lift=normalize(n*.62+dir*.78);
   float spin=(loose>.5 ? 6.283 : -6.283)*turns, start=phase+1.4*group;
   for(int i=0;i<2;i++){
     // The second step along the hair gives its direction.
     float s=t+.02*float(i);
     float wiggle=.046*(sin(5.*s+phase)-sin(phase));
     vec3 bend=across*(wiggle+.12*group*(s-.5))+bow*(1.-s);
     vec3 at=root+len*s*(1.-.20*curl)*(dir+bend);
     at+=coil*smoothstep(0.,.35,s)*(across*(sin(spin*s+start)-sin(start))+lift*(cos(spin*s+start)-cos(start))+.7*n);
     if(i==0) p=at; else tangent=normalize(at-p+dir*1.e-7);
   }
   vec3 view=uCam-p;
   vec3 right=cross(view,tangent);
   float width=scalp ? mix(.000063,.000124,r) : mix(.000056,.000112,r);
   // Never thinner than about half a pixel, at any zoom.
   float radius=max(width,min(.00031,.5*uBeard.z)*length(view));
   p+=side*radius*(1.-.93*t*t)*right/max(length(right),.0001);
   vAction=tangent;
   vZ1.z=width/radius;
   vP=p;
 }
 vec3 q=p;
 if(uAlloy<.5 && uOutfit.x>1.5 && aP.y<-.09){
   // The folded fabric sits above the neck. Displace it before breathing and shoulder rotation.
   vec3 at=aP*vec3(1000.,-1000.,1000.);
   float band=smoothstep(98.,108.,at.y)*(1.-smoothstep(117.,139.,at.y));
   float front=smoothstep(-16.,6.,at.z);
   float lift=uOutfit.x<2.5 ? smoothstep(-7.,8.,collarFlap(at.xy)) : 0.;
   float side=smoothstep(-6.,10.,at.y-neckline(at,-1000.*collar));
   q+=aN*side*(.006*band+.007*front*lift);
 }
 q.x*=mix(1.0,uSize,1.0-smoothstep(-0.17,-0.12,aP.y));
 if(uAlloy<.5 && (uBreath.x>.001 || uBreath.y>.001)){
   float chestMask=1.-smoothstep(-0.185,-0.118,aP.y);
   float frontChest=smoothstep(-0.02,0.06,aP.z);
   // Taper trapezius/clavicle lift toward the outer shoulder so the silhouette stays rounded.
   float trapLift=smoothstep(0.025,0.11,abs(aP.x))*(1.-0.42*smoothstep(0.135,0.215,abs(aP.x)));
   q.z+=chestMask*(0.011*frontChest+0.003)*uBreath.x;
   q.x*=1.+chestMask*0.024*uBreath.x;
   q.y+=chestMask*(0.008+0.012*trapLift)*uBreath.y;
 }
 vec3 world;
 if(head>=1.0){
   world=(uM*vec4(q,1.)).xyz;
 }else{
   // Interpolate the spine, then rotate the cross-section in an orthonormal
   // frame. Mixing the transformed skin points directly narrows a twist.
   vec3 axis=vec3(0.,q.y,mix(-0.029,-0.022,head));
   vec3 center=mix((uMb*vec4(axis,1.)).xyz,(uM*vec4(axis,1.)).xyz,head);
   vec3 x=normalize(mix(uMb[0].xyz,uM[0].xyz,head));
   vec3 z=normalize(cross(x,mix(uMb[1].xyz,uM[1].xyz,head)));
   mat3 frame=mat3(x,cross(z,x),z);
   float size=mix(length(uMb[0].xyz),length(uM[0].xyz),head);
   world=center+frame*(q-axis)*size;
   vN=normalize(transpose(mat3(uM))*frame*vec3(vN.x/mix(uSize,1.,head),vN.yz));
 }
 gl_Position=uVP*vec4(world,1.);}`;

export const SKIN_FS = /* glsl */ `#version 300 es
precision highp float;
uniform float uAlloy; uniform vec4 uMouth;
uniform sampler2D uPortrait; uniform float uComplexion; in vec2 vLipUV; in vec3 vNeutral; in vec3 vAction; in vec3 vGrain; in vec3 vRest; in vec3 vP; in vec3 vN; in vec4 vZ0; in vec4 vZ1; in vec4 vZ2;
in vec2 vBeard; uniform vec3 uBeard; uniform vec3 uBeardHair;
${SHIRT_CUT}
${SHIRT_DETAIL}
uniform vec3 uCam; uniform vec3 uSkin; uniform vec3 uBrow; uniform vec3 uShirt; uniform float uAge; uniform float uEyeR; uniform float uCry;
uniform float uSilver; uniform float uTissue; uniform float uWings;
uniform vec3 uHair; uniform float uHairOn; uniform sampler2D uBrowAtlas; uniform sampler2D uDetail; uniform int uDebug; uniform vec4 uLip; uniform vec2 uGroom; uniform vec4 uSkinX; uniform vec4 uBrowS; uniform vec4 uBrowE;   // uBrowE: brow down, inner raise (sad), whole-brow raise L, R (surprise) (1.25.12: the painted brows follow the face)
out vec4 o;
${NOISE}${SCALP}
uniform vec4 uSpeech;
uniform vec2 uRound; uniform float uGather;
uniform vec4 uSide2;
uniform float uLX;
uniform float uWrinkles;
uniform vec4 uExpr;
uniform float uMoist; uniform float uApart; uniform vec4 uTongueAt; uniform float uLipEdge;   // tip x, tip y, half width, amount; lower lip rim, all in millimeters
${RIM_GLSL}
uniform vec4 uMidface;
${MOUTH_GLSL}
${LIP_GLSL}
// Baby hairs, brushed into small swoops that overlap along the hairline.
float laidHairs(vec3 p, float amount){
  float below=-hairEdge(p);
  if(amount<.01 || below<-.006 || below>.018 || p.z<.026) return 0.;
  float along=atan(abs(p.x)/uTempleScale,p.y-uEye.y+.012)*.072;
  float ink=0.;
  for(int i=0;i<5;i++){
    float j=float(i);
    float seed=h3(vec3(j,1.7,sign(p.x)+2.));
    float mid=.014+j*.019+seed*.005;
    float u=(along-mid)/(.015+seed*.006);
    if(u<-.13 || u>1.24)continue;
    float len=mix(.002,.010,seed)*amount;
    float v=u+.045*sin(j+u*4.);
    float high=sin(3.32*clamp(v+.02,0.,1.))*(.82+v*.52)*len;
    float x=below-high+.0012;
    float envelop=mix(.0037,.00035,smoothstep(.1,1.,v));
    float strength=1.-smoothstep(.05,1.22,abs(x)/envelop);
    float wave=vn(vec3((x+.0010*sin(v*4.+j))*6480.,v*2.8,j+seed));
    ink=max(ink,strength*smoothstep(.19,.67,wave)*(1.-smoothstep(.58,1.,v)));
  }
  return ink*smoothstep(0.,.25,amount)*smoothstep(.032,.050,p.z)*smoothstep(.013,.024,along);
}
vec4 tri(vec3 p, vec3 w, float s){ return texture(uDetail,p.zy*s)*w.x+texture(uDetail,p.xz*s)*w.y+texture(uDetail,p.xy*s)*w.z; }
float browMask(vec3 p){
  // Keep painted hairs and the forehead aligned on a one-sided furrow.
  float left=smoothstep(-.008,.008,p.x*uLX);
  float T=uBrowE.x*mix(uSide2.y,uSide2.x,left);
  float ax=(abs(p.x)-max(0.007,uEye.x-0.023-T*0.001))*1.12; float u=clamp(ax/0.058,0.0,1.0);
  float pk=u<0.62?u/0.62:(1.0-u)/0.38;
  float cy=uEye.y+0.014+uBrowS.z+mix(0.006*uBrowS.x*sin(u*2.6),0.0075*pk,uBrowS.w)-0.004*u
    -T*(0.0007+0.0058*(1.0-u))+uBrowE.y*(0.002+0.011*(1.0-u))+mix(uBrowE.w,uBrowE.z,left)*(0.004+0.005*u);
  float th=mix(0.0048,0.0022,u*u)*uBrowS.y*(1.0+0.08*T);
  float m=1.0-smoothstep(th*0.5,th,abs(p.y-cy));
  m*=smoothstep(-0.002,0.006,ax)*(1.0-smoothstep(0.052,0.062,ax));
  // Sample hairs in the animated brow frame, with a soft shadow underneath.
  float v=(p.y-cy)/max(th,0.0004);
  vec2 uv=vec2((ax+0.004)/0.068,(p.x>0.0?0.25:0.75)+clamp(v,-1.48,1.48)*0.16);
  float hairs=texture(uBrowAtlas,uv).a*smoothstep(0.,0.095,uv.x)*(1.-smoothstep(.88,1.,uv.x));
  // Feather the inner brow so individual hairs lead into the arch.
  float body=.44*m*smoothstep(.01,.24,u);
  return (body+(1.-body)*min(1.,hairs*1.12))*smoothstep(0.028,0.062,p.z);
}
// Sparse, irregular pigment islands. Filter the edge at the current pixel scale.
float pigment(vec2 uv){
  vec2 cell=floor(uv);
  vec3 seed=vec3(cell,cell.x*0.73+cell.y*1.37);
  vec2 center=0.22+0.56*vec2(h3(seed+3.),h3(seed+9.));
  float r=0.052+0.138*h3(seed+5.);
  float px=max(0.03,0.5*length(fwidth(uv)));
  float d=length((fract(uv)-center)*vec2(1.,1.19));
  return (1.-smoothstep(r*0.4-px,r+px,d))*smoothstep(0.36,0.89,h3(seed+1.))*(1.-smoothstep(0.07,0.32,px));
}
// Cut hairs and pores under a beard: short strokes in millimeters of the
// neutral face. Each cell holds one, and distance fades them to their average.
float follicles(vec3 p,float px){
  float seen=1.-smoothstep(.15,.48,px);
  if(seen<=0.) return .22;
  float sum=0.;
  for(float k=0.;k<2.;k++){
    vec3 q=(p+k*vec3(.31,.47,.29))/vec3(.52,.74,.60), id=floor(q)+19.*k;
    vec3 c=.30+.40*vec3(h3(id+1.),h3(id+4.),h3(id+8.));
    vec3 d=(fract(q)-c)*vec3(.52,.74,.60);
    d.x+=(h3(id+11.)-.5)*.9*d.y;
    float r=length(d*vec3(1.,.34,.62)), wide=mix(.055,.105,h3(id+6.));
    sum=max(sum,(1.-smoothstep(wide-.6*px,wide+.03+.6*px,r))*(.45+.55*h3(id+9.)));
  }
  return mix(.22,sum,seen);
}
${ALLOY_FACE}
void main(){
  if(uAlloy>.5){
    // Tuck the lower edge into the bearing without clipping a moving chin.
    float edge=-.043-.041*smoothstep(-.030,.055,vRest.z)+.021*smoothstep(.026,.088,-vRest.z);
    if(vRest.y<edge) discard;
    vec3 tint;
    vec3 lit=fxA(alloyFace(tint));
    o=vec4(partTint(lit,tint),1.);
    return;
  }
  if(uDebug==1){
    float coverage=mix(float(uLayers.x==1.),float(uLayers.y==1.),reveal(vP.x));
    if(coverage<.5)discard;
    o=vec4(.29,.79,.68,1.); return;
  }
  if(vZ2.w>0.){
    vec3 lit=inspectLayer(vP.x,fxA(mouthColour()*(1.-vec3(.42,.50,.54)*uApart)),normalize(vN),vec3(.17,.04,.03),.24,vec3(.001));
    o=vec4(partTint(lit,partMouth),1.);return;
  }
  if(vP.y < -0.292 + 1.2*vP.x*vP.x) discard;
  vec3 Ng=normalize(vN); vec3 V=normalize(uCam-vP);
  if(vBeard.y>0.){
    float t=vZ1.x, r=vZ2.z;
    vec3 tangent=normalize(vAction);
    float key=max(0.,dot(Ng,L0)), rim=pow(1.-max(0.,dot(Ng,V)),3.);
    float th=dot(tangent,normalize(L0+V))-.13*(r-.5);
    float sheen=exp(-26.*th*th)*(.15+.85*key);
    // Preserve each strand's pigment all the way up the strip and through
    // jaw motion. Greying clusters around the temples and chin first.
    vec3 natural=vZ0.z>.5 ? uHair : uBeardHair, pigment=natural;
    if(uSilver>0. && vZ0.z<1.5){
      float chin=(1.-smoothstep(.012,.044,abs(vRest.x)))*smoothstep(.035,.066,-vRest.y);
      float temple=smoothstep(.039,.064,abs(vRest.x));
      float cluster=.73+.27*sin(410.*vRest.x+2.*sin(vRest.y*196.));
      float amount=uSilver*(.68+1.45*chin+.65*temple)*cluster;
      float seed=fract(vZ2.x*3.91+vZ2.y*7.37+r*.76);
      float silver=1.-smoothstep(amount*.46,amount,seed);
      pigment=mix(natural,vec3(.27,.26,.25)*(.31+.86*vZ2.y),silver);
    }
    vec3 col=(pigment+.003)*(.34+.56*key+.19*rim)*(.55+.8*r);
    col+=vec3(.021,.018,.016)*(.16+.84*vZ2.x)*(sheen+.3*rim)*uStudio.z;
    col*=mix(vec3(1.),keyTint(),key);
    col*=.58+.51*t+.19*vZ2.y;
    float alpha=(1.-smoothstep(.27,1.,abs(vZ1.y)))*(.74+.23*r)*vZ1.z;
    vec3 lit=inspectLayer(vP.x,fxA(pow(aces(col),vec3(1./2.2))),Ng,pigment,t,.021*vec3(sheen));
    o=vec4(partTint(lit,partHair)*alpha,alpha); return;
  }
  // The source head has a 48 mm lip seam. Trace its raised border,
  // the two peaks of the bow and the rolled underside of the lower lip.
  float side=abs(vLipUV.x), u=clamp(side/24.,0.,1.);
  float cornerFold=smoothstep(.7,1.,u)*(1.-smoothstep(24.,26.,side));
  float lowerLip=1.-smoothstep(-.45,.45,vLipUV.y);
  float parted=smoothstep(.025,.14,uMouth.z)*vAction.x;
  float upper=lipTop(side,parted), bottom=lipBottom(side);
  float edge=min(24.9-side,min(upper-vLipUV.y,bottom+vLipUV.y)+.67*cornerFold);
  // Lip liner sits on the border and just outside it.
  edge+=.45*uLipForm.z;
  // Seen close, the border of a real lip is a fraction of a millimeter wide
  // and slightly uneven. At a distance blend across the pixel footprint.
  float lipPx=length(fwidth(vLipUV));
  float feather=max(mix(.95,.42,max(uLip.a,uLipForm.z))*exp2(-1.25*uLips.y)+.22*lowerLip,.72*fwidth(edge));
  if(abs(edge)<3.) edge+=(.42*(vn(vec3(vLipUV*vec2(1.15,.7),3.))-.5)+.16*(vn(vec3(vLipUV*vec2(3.1,2.3),9.))-.5))*(1.-.6*max(uLip.a,uLipForm.z));
  float lips=smoothstep(-feather,feather,edge)*smoothstep(.045,.065,vRest.z);
  float lipsW=max(lips,smoothstep(.025,.22,vZ0.x));
  float lid=vZ0.y, nose=vZ0.z, ears=vZ0.w;
  float cheek=vZ1.x, cav=vZ1.y*2.0-1.0, ao=vZ1.z, margin=vZ1.w, beard=vZ2.x, inner=vZ2.y;
  vec3 chest=vP*vec3(1000.,-1000.,1000.);
  float crew=118.+18.*smoothstep(0.,60.,chest.z)-10.*smoothstep(30.,90.,abs(chest.x));
  float collar=-.001*neckline(chest,crew);
  float clothAA=max(.3,.64*max(fwidth(chest.x),fwidth(chest.y)));
  float shirt=1.-smoothstep(collar-0.002,collar+0.002,vP.y);
  // skin tone: compress chroma (raw swatches are too saturated in linear light, esp. deep tones)
  float lumS=dot(uSkin,vec3(0.2126,0.7152,0.0722)); float darkS=1.0-smoothstep(0.05,0.4,lumS);
  vec3 base=lumS*pow(max(uSkin/lumS,vec3(1e-3)),vec3(mix(0.68,0.59,darkS)));
  // detail texture, triplanar, 2cm tile + 7cm tile for freckle scale
  vec3 w=pow(abs(Ng),vec3(4.0)); w/=w.x+w.y+w.z;
  vec4 d1=tri(vGrain,w,50.0); vec4 d2=tri(vGrain+0.37,w,14.0);
  vec2 t1=d1.xy*2.0-1.0;
  float dist=length(uCam-vP);
  float stz=uSkinX.z; float poreK=clamp(1.0-stz,0.1,1.7)*(0.55+0.5*nose+0.25*cheek-0.4*lips)*(1.0-shirt)*(1.0+uAge*0.6);
  vec3 pert=w.x*vec3(0.0,t1.y,t1.x)+w.y*vec3(t1.x,0.0,t1.y)+w.z*vec3(t1.x,t1.y,0.0);
  // Let subpixel pores affect roughness rather than flickering on moving faces.
  float footprint=length(fwidth(vP));
  float detail=1.0-smoothstep(0.00022,0.00125,footprint);
  poreK*=(0.32+0.68*detail)*(1.05+0.76*uComplexion);
  vec3 N=normalize(Ng+pert*poreK);
  vec3 Nd=normalize(Ng+pert*poreK*0.3); // diffuse sees blurred normal
  vec3 alb=base;
  alb*=1.0+(d1.z-0.5)*0.35+(d2.z-0.5)*0.45;           // micro mottling + freckle-level spots
  float blood=fbm(vGrain*38.);
  alb*=mix(.91,1.09,blood);
  vec3 redden=vec3(1.0,0.78,0.76);
  float flush=clamp(nose*0.5+ears*0.5+smoothstep(0.15,0.8,cheek)*0.55+lipsW*0.45+lid*0.3+inner*0.8,0.0,1.0);
  alb*=mix(vec3(1.0),redden,flush*0.62*(1.0-darkS*0.55));
  float frontF=smoothstep(0.0,0.05,vP.z);
  alb*=mix(vec3(1.0),vec3(1.0,0.7,0.72),clamp(smoothstep(0.1,0.7,cheek)*(uSkinX.x-0.35)*1.4,-0.25,0.7)*(1.0-darkS*0.5)*frontF);   // blush slider
  // Cheeks warm as a smile lifts them. Deeper skin shifts less, toward red-brown.
  alb*=mix(vec3(1.),mix(vec3(1.02,.80,.82),vec3(1.03,.88,.85),darkS),.62*smoothstep(.12,.75,cheek)*smoothstep(.18,.9,vAction.x)*frontF);
  vec2 pt=vec2(abs(vRest.x),vRest.y)*1000.;
  // A transition from the warm malar pad into a cooler jaw. Anchor
  // perfusion in the resting face to avoid sliding during a smile.
  vec2 malar=(pt-vec2(37.,1.))/vec2(23.,13.);
  float capillary=exp(-dot(malar,malar))*frontF*(1.-lid);
  float pigmentShift=(blood-.5)*.26+.8*(d2.z-.5);
  alb*=1.+vec3(.08,-.13,-.105)*capillary*(.48+uSkinX.x+pigmentShift);
  alb*=1.+vec3(.35,-.17,-.32)*pigmentShift*frontF*(1.-lipsW)*uComplexion;
  if(uSkinX.y>0.){
    vec2 uv=1000.*(vRest.xy+vec2(sign(vRest.x)*0.23,0.18)*(0.09-vRest.z));
    float spots=pigment(uv/4.9)+0.62*pigment(mat2(.8,.6,-.6,.8)*uv/2.7);
    float saddle=exp(-pow(abs(pt.y-8.+0.1*pt.x)/16.,2.));
    float zone=(0.12+0.88*saddle)*frontF*(1.-max(lipsW,lid))*smoothstep(-60.,-16.,pt.y);
    alb*=1.-vec3(0.49,0.69,0.76)*min(0.95,spots*zone*uSkinX.y);
  }
  alb=mix(vec3(dot(alb,vec3(0.2126,0.7152,0.0722))),alb,1.0+0.2*stz);
  alb*=mix(vec3(1.0),vec3(0.92,0.93,0.97),beard*0.25*(1.0-darkS*0.5));    // subtle neutral jaw/upper-lip tone
  alb*=mix(vec3(1.0),vec3(0.86,0.84,0.9),smoothstep(0.35,0.8,lid)*step(vP.y,uEye.y)*0.5);
  // Mix in perceptual space so a sheer dark shade retains its hue.
  // The upper lip receives less light. Pigment stays inside the roll.
  float lipHeight=abs(vLipUV.y)/max(1.,mix(upper,bottom,lowerLip));
  float seamLip=(1.-smoothstep(.0,.30,lipHeight))*lips;
  float border=smoothstep(0.,max(.6,2.4-1.6*uLip.a),edge);
  float centre=1.-smoothstep(.12,.95,u);
  vec3 natural=lipBare(base,darkS,lipHeight,lowerLip,u);
  vec3 shade=uLip.rgb*(1.-.39*darkS);
  float coverage=uLip.a*mix(.40+.51*uLip.a,1.,border);
  coverage*=mix(.72+.28*uLip.a,1.,lowerLip);
  if(finish(4.)){
    // Ombre: a deep outline that melts into a lighter middle.
    float middle=(1.-smoothstep(.10,.86,lipHeight))*(1.-smoothstep(.25,.92,u));
    shade*=mix(vec3(.34,.28,.32),mix(vec3(1.22),vec3(1.5,1.36,1.36),1.-darkS),middle);
  }
  vec3 lipC=mix(sqrt(natural),sqrt(shade),coverage);
  lipC*=lipC;
  lipC*=mix(.93,1.05,lowerLip)*mix(.90,1.10,fbm(vRest*vec3(920.,360.,310.)))*mix(vec3(.90,.84,.86),vec3(1.10,1.13,1.12),vn(vec3(vLipUV*vec2(.62,.40),17.)));
  // Pencil a deeper shade of whatever is on the lips along their border.
  float pencil=uLipForm.z*(1.-smoothstep(.55,2.3+.8*uLipForm.z,edge))*(1.-.35*smoothstep(.8,1.,u));
  lipC=mix(lipC,lipC*vec3(.40,.29,.31),pencil);
  // Warm contact shadow beneath the roll, visible even with a matte finish.
  float underRoll=lowerLip*centre*(exp(-pow(abs(edge+1.2)*.37,2.))+.75*smoothstep(-8.,-1.,edge)*(1.-smoothstep(-1.,.4,edge)))*frontF;
  alb*=1.-vec3(.20,.27,.25)*underRoll;
  alb=mix(alb,lipC,lips);
  // Parted lips turn their moist lining outwards. It is redder and shinier
  // than the dry skin, takes no lipstick and hides the dark closed seam.
  float ajar=smoothstep(.10,.42,uMouth.z)*(1.-.75*uRound.y);
  float moist=lips*ajar*(1.-smoothstep(.10,.46,lipHeight))*(1.-.7*smoothstep(.62,.95,u))*mix(.55,1.,lowerLip);
  alb=mix(alb,mix(base*vec3(.92,.36,.38),vec3(.47,.125,.135),.62),moist*(.72-.38*uLip.a));
  // The baked occlusion is for a closed mouth. Release its dark corners.
  vec2 hinge=vec2((side-23.)/7.,vLipUV.y/8.);
  ao=mix(ao,1.,.75*ajar*exp(-dot(hinge,hinge))*frontF);
  float creaseLip=cornerFold*(1.-smoothstep(.0,2.1,abs(vLipUV.y)))*frontF;
  alb*=1.-max(.52*seamLip*(1.-.85*ajar),.68*creaseLip*(1.-.72*ajar))*(1.-.58*parted);
  vec3 eR=vec3(-uEye.x,uEye.y,uEye.z); vec3 ec=vP.x>0.0?uEye:eR;
  float isUp=smoothstep(-.002,.003,vRest.y-ec.y);
  // Soft socket shadow, with the fold and the wet rim on the moving lid.
  vec2 orbit=(vRest.xy-ec.xy)/uEyeR;
  float socket=exp(-dot(orbit*vec2(0.69,1.02),orbit*vec2(0.69,1.02)))*frontF;
  float foldY=orbit.y-0.54+0.24*orbit.x*orbit.x;
  float lidFold=exp(-foldY*foldY*150.0)*socket;
  float trough=orbit.y+0.65-0.23*orbit.x*orbit.x+vAction.x*0.035;
  float underEye=exp(-trough*trough*51.)*socket;
  alb*=1.-vec3(.43,.50,.49)*socket*(1.-.27*darkS)-.38*lidFold-(.24+.18*uAge)*underEye;
  // The raised cheek catches light just below the crease of the lower lid.
  float cushion=exp(-pow(abs(trough-.18)*6.5,2.))*socket*vAction.x;
  alb*=1.+vec3(.17,.12,.09)*cushion;
  // Millimeters from the moving lid edges. Shading the scanned lid zone
  // instead stretched into a dark band over the whole lid on a blink.
  float eyeSide=vP.x>0.?1.:-1., eyeT=(abs(vP.x)-uRimX.x)/uRimX.y;
  float lidZone=smoothstep(uEye.z+.004,uEye.z+.010,vP.z)*(1.-smoothstep(.98,1.10,abs(eyeT)));
  float overLid=(vP.y-rim(abs(vP.x),eyeSide,0))*1000., underLid=(rim(abs(vP.x),eyeSide,1)-vP.y)*1000.;
  float isLid=step(.02,lid)+step(.3,margin)*isUp;
  float rootLine=lidZone*min(1.,isLid)*exp(-pow(max(0.,overLid)/.55,2.))*smoothstep(-1.02,-.55,eyeT);
  alb*=1.-vec3(.50,.55,.56)*rootLine;
  alb*=1.-vec3(.18,.27,.24)*socket*isUp*(1.-lid);
  // Warm the lower lash margin, tapering into the surrounding skin.
  alb*=1.-vec3(.05,.20,.19)*socket*(1.-isUp)*smoothstep(.26,.83,lid);
  alb*=1.-0.40*margin*isUp;
  float hairShade=vZ2.z;
  ao*=1.0-mix(0.56,0.39,darkS)*hairShade;
  alb=mix(alb,base*vec3(0.85,0.55,0.55),margin*0.45);             // moist lid rim
  alb=mix(alb,base*vec3(0.95,0.55,0.58),inner*0.7);               // caruncle
  float beardArea=beard*(1.0-lipsW)*(1.0-shirt)*uGroom.x;
  float hairSpot=max(beardArea,vBeard.x)>.001 ? follicles(vNeutral,length(fwidth(vNeutral))) : 0.;
  // Hair under the skin reads as a cool shadow, not as paint.
  alb=mix(alb,uBeardHair*0.48+.05*base,beardArea*(0.27+0.68*hairSpot));
  alb=mix(alb,uBeardHair*.48+.07*base,vBeard.x*(.45+.55*vBeard.x)*min(.96,mix(.30,1.06,uBeard.y)*(.70+.55*hairSpot)));
  // Carry a little silver through to cropped stubble behind the strands.
  if(uSilver>0. && vBeard.x>0.){
    float roots=mix(.2,hairSpot,detail)*vBeard.x*.18*uSilver;
    // A flecked grey chin still reads at phone size, when most individual hairs are subpixel.
    float silverChin=smoothstep(.041,.066,-vRest.y)*(1.-smoothstep(.019,.048,abs(vRest.x)));
    alb+=vec3(.16,.15,.14)*roots;
    float grey=(.11+.31*silverChin)*smoothstep(.08,.94,uSilver)*min(1.,vBeard.x*1.7)*uBeard.y;
    alb=mix(alb,vec3(.22,.21,.20)*(.25+1.4*hairSpot),grey);
  }
  // Eyeliner thickens towards the outer corner. The lower line stays thin.
  float linerW=(.10+.95*uGroom.y)*(.40+.75*smoothstep(-.8,.6,eyeT))*(1.-.7*smoothstep(.78,1.04,eyeT));
  float linerAA=max(.20,fwidth(overLid));
  float upperLine=(1.-smoothstep(linerW-linerAA,linerW+linerAA,overLid))*min(1.,isLid)*smoothstep(-1.,-.72,eyeT);
  float lowerLine=exp(-pow((underLid-.35)/.42,2.))*.34*smoothstep(-.3,.7,eyeT)*(1.-isUp);
  float lidLine=lidZone*max(upperLine,lowerLine);
  alb=mix(alb,vec3(0.012,0.009,0.008),smoothstep(0.,.45,uGroom.y)*(.55+.4*uGroom.y)*lidLine);
  float bm=browMask(vP); alb=mix(alb,uBrow*0.84,bm);
  // Rest-space projection keeps pores on the moving surface. Reject the reference
  // eyes, brows and lip seam so the animated features remain independent.
  if(uComplexion>0.0){
    vec2 mm=vRest.xy*1000.0;
    vec2 uv=(vec2(258.,282.)+mm*vec2(2.27,-2.25))/512.;
    vec2 q=vec2(abs(mm.x),mm.y);
    float face=smoothstep(0.033,0.075,vRest.z)*smoothstep(-84.,-65.,mm.y)*(1.-smoothstep(79.,99.,mm.y));
    // Stop before the outline of the frontal skin sample reaches the jaw.
    float cheekEdge=65.-31.*smoothstep(21.,81.,-mm.y);
    face*=1.-smoothstep(cheekEdge-17.,cheekEdge,q.x+23.*smoothstep(42.,75.,q.y));
    face*=smoothstep(0.78,1.12,length((q-vec2(31.,28.))/vec2(21.,10.)));
    face*=smoothstep(0.76,1.24,length((q-vec2(31.,47.))/vec2(31.,10.)));
    face*=smoothstep(0.78,1.15,length((q-vec2(0.,-40.))/vec2(30.,11.)));
    face*=smoothstep(0.45,1.12,length((q-vec2(9.,-12.))/vec2(7.,4.)));
    vec3 raw=texture(uPortrait,uv).rgb;
    vec3 low=textureLod(uPortrait,uv,3.8).rgb;
    vec3 grain=clamp((raw+0.09)/(low+0.09),vec3(0.52),vec3(1.45));
    vec3 tone=clamp(low/vec3(0.76,0.55,0.455),vec3(0.60),vec3(1.25));
    alb*=mix(vec3(1.),pow(grain,vec3(1.32))*mix(vec3(1.),tone,.43-.22*darkS),uComplexion*face*(1.-bm)*(1.-lipsW)*(1.-beardArea));
  }
  // Tissue compression follows the nose wing, outer canthus and cheek in rest space.
  // Occlude the underside of the nasal wings using the actual folded surface.
  float hollow=nose*smoothstep(-20.,-14.,pt.y)*(1.-smoothstep(-13.,-7.,pt.y));
  hollow*=smoothstep(0.05,0.43,1.-ao+max(0.,cav));
  ao*=1.-.69*hollow;
  // Keep reflected light on the alar rim and warmth inside the fold.
  alb*=1.-vec3(.035,.12,.105)*hollow;
  // Paint the nostrils and the creases of the wings on the scanned head, so
  // they stay on the same tissue at every nose width, tilt and expression.
  float nostril=0.;
  if(nose>.02 && uAlloy<.5){
    vec3 q=vec3(abs(vNeutral.x),vNeutral.yz);
    vec2 hole=mat2(.77,.64,-.64,.77)*(q.xz-vec2(9.2,100.2))/vec2(4.7,2.5);
    nostril=(1.-smoothstep(.5,1.35,dot(hole,hole)))*smoothstep(-18.,-15.8,q.y)*(1.-smoothstep(-12.4,-11.6,q.y));
    alb*=mix(vec3(1.),vec3(.34,.17,.14),nostril);
    ao*=1.-.72*nostril;
    // Where the wing meets the cheek, and the softer dip beside the tip.
    float hug=q.x-18.6+.028*(q.y+7.)*(q.y+7.);
    float crease=exp(-hug*hug*.55)*smoothstep(-17.,-11.,q.y)*(1.-smoothstep(-3.,3.,q.y));
    float dip=q.x-12.3-.35*(q.y+5.);
    dip=exp(-dip*dip*.22)*smoothstep(-12.,-7.,q.y)*(1.-smoothstep(-2.,4.,q.y))*smoothstep(94.,99.,q.z);
    float groove=(.09+.17*uWings)*(crease+.7*dip)*(1.-nostril);
    ao*=1.-groove;
    alb*=1.-vec3(.10,.26,.25)*groove;
  }
  float foldX=16.+0.52*(-pt.y-12.)-0.006*pow(abs(pt.y+23.),2.);
  float creaseX=pt.x-foldX;
  float foldMask=smoothstep(-46.,-28.,pt.y)*(1.-smoothstep(-15.,-6.,pt.y));
  float smileLine=exp(-creaseX*creaseX*0.48)*foldMask;
  // The cheek folds over the lip from the nose wing to just outside the
  // corner. A deeper tuck beside the corner ends every smile, open or closed.
  float grin=vAction.x*frontF*(1.-lipsW)*(1.-.75*vBeard.x);
  // The corner travels outwards as it smiles. Start the middle of the fold
  // further out so the finished line stays smooth.
  float bend=creaseX-2.3*exp(-pow((pt.y+26.)*.13,2.));
  float roll=bend/(1.5+.055*max(0.,-pt.y-12.));
  float cheekFold=exp(-roll*roll)*smoothstep(-47.,-36.,pt.y)*(1.-smoothstep(-19.,-11.,pt.y));
  vec2 tuckAt=(pt-vec2(27.-.02*pow(pt.y+39.,2.),-39.))/vec2(1.5,5.2);
  float tuck=exp(-dot(tuckAt,tuckAt));
  float foldDepth=grin*(.62+.24*uAge)+.48*uTissue*frontF*(1.-lipsW)*(1.-.75*vBeard.x);
  vec3 foldSlope=vec3(sign(vRest.x),.45,0.)*(-.62*roll*cheekFold-.80*tuckAt.x*tuck)*foldDepth;
  N=normalize(N+foldSlope);
  Nd=normalize(Nd+.8*foldSlope);
  alb*=1.-vec3(.20,.29,.30)*min(1.,cheekFold+.9*tuck)*foldDepth;
  vec2 corner=pt-vec2((uEye.x+uEyeR)*1000.+2.,uEye.y*1000.);
  float rays=pow(0.5+0.5*cos(21.*atan(corner.y,max(corner.x,0.01))+0.14*corner.x),6.);
  rays*=smoothstep(1.,6.,corner.x)*(1.-smoothstep(7.,17.,length(corner)));
  float wrinkle=pow(0.5+0.5*sin(1.4*pt.y+0.028*pt.x*pt.x),5.)*exp(-dot((pt-vec2(8.,16.))/9.,(pt-vec2(8.,16.))/9.));
  float activity=smileLine*(0.04+0.11*vAction.x+.08*uAge)+rays*(0.18*vAction.y+0.12*vAction.x)+wrinkle*0.19*vAction.z;
  // Skin keeps its red in the shade, so a crease never turns grey.
  const vec3 CREASE=vec3(.76,1.08,1.12);
  alb*=1.-CREASE*activity*frontF*(0.68+0.55*uAge);
  // Subtle planes of the philtrum and the hollow beneath the lower lip.
  float bow=exp(-pow(abs(pt.y+24.)*0.17,2.))*exp(-pt.x*pt.x*0.055)*frontF;
  float chin=exp(-pow(abs(pt.y+55.)*0.21,2.)-pt.x*pt.x*0.004)*frontF;
  alb*=1.-0.05*bow-0.16*chin;
  // Broad paired muscles descend from behind the jaw toward the collar.
  float throat=smoothstep(-.02,.026,vRest.z)*smoothstep(-.133,-.114,vRest.y)*(1.-smoothstep(-.081,-.055,vRest.y));
  float cord=(pt.x-13.-0.55*(pt.y+129.))*0.14;
  float neckSlope=cord*exp(-cord*cord)*throat;
  vec3 neckNormal=vec3(sign(vRest.x),-0.55,0.)*neckSlope*(.38+.43*uTissue);
  N=normalize(N+neckNormal);
  Nd=normalize(Nd+neckNormal);
  // Use the unposed face as the map. Filter submillimetre relief as it leaves view.
  float macro=1.-smoothstep(.00017,.00048,length(fwidth(vRest)));
  float relief=0.;
  float skinZone=frontF*max(nose,cheek)*(1.-max(lipsW,lid))*(1.-vBeard.x);
  if(macro*skinZone>0.){
    // Jitter each follicle's position and radius. The rim faces the hollow,
    // so a grazing light picks out a different edge as the head turns.
    vec2 uv=mat2(.8,.6,-.6,.8)*(vRest.xy+vec2(.23,.36)*vRest.z)*1640.;
    vec3 key=vec3(floor(uv),6.);
    vec2 offset=fract(uv)-.22-.56*vec2(h3(key),h3(key+4.));
    vec2 r=offset*vec2(1.14,.92)/(.085+.125*h3(key+8.));
    float pore=exp(-dot(r,r))*macro*skinZone*min(1.,poreK)*(.5+.5*h3(key+12.));
    vec3 slope=vec3(mat2(.8,-.6,.6,.8)*r,0.)*pore;
    N=normalize(N-.34*slope);
    Nd=normalize(Nd-.11*slope);
    alb*=1.-.13*pore;
    relief=.07*pore;
  }
  // Creases, cushions and the pale roll around the border. The same height
  // field bends the light and tints the grooves.
  float coat=0., fold=0.;
  vec3 filmN=N;
  if(edge>-5.){
    // Gathered lips crease more deeply.
    float creased=min(1.,uLips.x+.38*uGather);
    float lines=creased*creased*1.75+.30*creased+.02;
    float across=mix(upper,bottom,lowerLip), e=max(.05,.6*lipPx);
    vec2 q=vLipUV;
    // A film of gloss fills the finest creases.
    float bridged=1.-(finish(3.)?.62:.30*uSpeech.y);
    float reliefMask=lips*smoothstep(-.2,1.1,edge)*smoothstep(.02,.12,lipHeight);
    vec2 skin=lipSkin(q,lipHeight,lowerLip,lipPx,lines);
    vec2 rise=vec2(0.);
    if(reliefMask>0.){
      float dy=e*(lowerLip>.5?-1.:1.)/max(1.,across);
      rise=vec2(lipSkin(q+vec2(e,0.),lipHeight,lowerLip,lipPx,lines).x,
        lipSkin(q+vec2(0.,e),lipHeight+dy,lowerLip,lipPx,lines).x)-skin.x;
      rise*=reliefMask/e;
      rise*=min(1.,1.05/max(length(rise),.001));
    }
    vec2 broad=(vec2(lipPads(q+vec2(.1,0.),lowerLip),lipPads(q+vec2(0.,.1),lowerLip))-lipPads(q,lowerLip))/.1*smoothstep(-1.5,1.5,edge);
    // The white roll: a fine ridge just outside the colour, brightest at the bow.
    float roll=exp(-pow((edge+.75)/(.62+.55*lipPx),2.))*uLipLook.w*mix(1.,.45,lowerLip)*(1.-smoothstep(.45,1.,u))*mix(1.,.55,smoothstep(.12,.7,lipPx));
    vec3 pads=vec3(broad,0.)*(1.-.55*parted), fine=vec3(rise,0.);
    // Too far away to see single creases, their shade and dullness remain.
    float blurred=smoothstep(.10,.42,lipPx)*lips*uLips.x*(.35+.65*uLips.x);
    fold=skin.y*reliefMask*(.25+.75*smoothstep(.05,.6,uLips.x))+.55*blurred;
    filmN=normalize(N-pads-fine*bridged*.8);
    N=normalize(N-pads-fine*bridged);
    Nd=normalize(Nd-.8*pads-.42*fine);
    alb*=1.-vec3(.13,.20,.19)*fold*(1.-.45*uLip.a);
    alb*=1.+.26*(skin.x-.02)*reliefMask;
    alb=mix(alb,alb*vec3(1.42,1.45,1.42)+.02,roll*(1.-lips)*(1.-.40*darkS));
    alb*=1.-.16*max(0.,uLips.y)*exp(-pow((edge-.5)*1.1,2.))*lips*(1.-uLip.a);
    relief+=.10*fold+.05*roll;
    coat=lips*smoothstep(.02,.20,lipHeight)*(1.-smoothstep(.62,1.02,lipHeight))*(1.-smoothstep(.55,1.,u))*mix(.62,1.,lowerLip)*(1.-.75*fold);
  }
  // The philtrum: two soft columns run from the nose to the peaks of the bow.
  if(vLipUV.y>6. && vLipUV.y<26. && side<14.){
    float t=clamp((vLipUV.y-8.)/14.,0.,1.), at=mix(5.9,3.7,t), wide=mix(2.1,1.6,t);
    float d=(side-at)/wide, run=smoothstep(7.5,11.,vLipUV.y)*(1.-smoothstep(17.,23.,vLipUV.y));
    float slope=-2.*d/wide*exp(-d*d)*sign(vLipUV.x);
    float valley=exp(-pow(side/(at*.62),2.));
    vec3 column=vec3(slope*.80,0.,0.)*run*uLipForm.y*frontF*(1.-lips)*(1.-vBeard.x);
    N=normalize(N-column); Nd=normalize(Nd-.8*column);
    alb*=1.-vec3(.16,.20,.20)*valley*run*uLipForm.y*(1.-lips);
  }
  // roughness by zone
  float fore=smoothstep(uEye.y+0.02,uEye.y+0.04,vP.y);
  // Follow the raised brow with shallow forehead folds. Fade below pixel resolution.
  float lift=max(uBrowE.y,mix(uBrowE.w,uBrowE.z,smoothstep(-0.02,0.02,vP.x)));
  float band=vP.y-uEye.y+1.7*vP.x*vP.x+0.0006*(d2.z-0.5)-0.004*lift;
  band+=.00065*uAge*(sin(vRest.x*137.+vRest.y*64.)+.30*sin(vRest.x*390.));
  float folds=frontF*smoothstep(0.025,0.036,band)*(1.0-smoothstep(0.048,0.06,band));
  folds*=1.0-smoothstep(0.001,0.0035,fwidth(band));
  float browWave=900.*band+uAge*(.55*sin(490.*band+vRest.x*96.)+.38*sin(vRest.x*227.));
  float crease=pow(.5+.5*cos(browWave),5.)*mix(1.,.37+.55*d2.z+.32*vn(vRest*76.),min(1.,uAge));
  alb*=1.0-CREASE*crease*folds*(0.12*uAge+0.14*lift);
  // Fine expressive relief in rest space. Leave the painted age detail intact at zero.
  float mature=uAge;
  if(uWrinkles>0. || mature>0. || uTissue>0.){
    float side=smoothstep(-.008,.008,vRest.x*uLX);
    float knit=uBrowE.x*mix(uSide2.y,uSide2.x,side);
    float blink=mix(uExpr.z,uExpr.y,side);
    float furrow=pt.x-3.7-.012*(pt.y-39.)*(pt.y-39.)+.55*(d2.z-.5);
    float glabella=exp(-.62*furrow*furrow-.007*(pt.y-42.)*(pt.y-42.));
    vec2 eyeOffset=pt-uEye.xy*1000.;
    float arcY=eyeOffset.y+12.-.02*eyeOffset.x*eyeOffset.x+.75*(d2.z-.5);
    float lowerFold=exp(-.46*arcY*arcY-.0045*eyeOffset.x*eyeOffset.x);
    float strain=crease*folds*lift+glabella*knit+smileLine*vAction.x+wrinkle*vAction.z;
    strain+=(rays+.6*lowerFold)*(1.-blink)*min(1.,vAction.y+.75*vAction.x);
    strain*=uWrinkles*(.54+.95*uAge);
    // The lower lid and mouth corner folds deepen later than the cheek crease.
    float late=mature*min(1.,mature);
    float eyeBag=exp(-.055*(arcY+2.4)*(arcY+2.4)-.003*eyeOffset.x*eyeOffset.x);
    float descent=pt.x-25.5+.29*(pt.y+39.)+1.3*(d2.z-.5);
    float cornerLine=exp(-.32*descent*descent-.006*(pt.y+50.)*(pt.y+50.));
    float vertical=(pt.x+(.14*pt.x-1.4)*(pt.y+29.)*.26)*1.36+2.9*d2.z;
    float fineLip=pow(.5+.5*cos(vertical),4.)*exp(-.047*(pt.y+29.)*(pt.y+29.))*
      smoothstep(2.,8.,pt.x)*(1.-smoothstep(18.,24.,pt.x))*(1.-smoothstep(.001,.003,footprint));
    float fade=1.-smoothstep(.0012,.0038,footprint);
    // Follow the orbit, separating the soft lower lid from the rim of the cheek.
    float hollow=arcY+5.7+.16*eyeOffset.x-.011*eyeOffset.x*eyeOffset.x;
    float valley=exp(-.08*hollow*hollow-.0026*eyeOffset.x*eyeOffset.x);
    float fan=pow(.5+.5*cos(.98*eyeOffset.y+.20*eyeOffset.x+2.8*d2.z),3.)*
      smoothstep(5.,17.,eyeOffset.x)*(1.-smoothstep(15.,29.,length(eyeOffset)))*smoothstep(1.,9.,-eyeOffset.y);
    float secondary=exp(-.5*(bend-3.7)*(bend-3.7))*foldMask;
    strain+=mature*(.58*crease*folds+1.28*glabella+1.44*smileLine+1.55*lowerFold+1.5*rays*fade);
    float arc=pt.x-37.+.22*(pt.y+33.)+.009*(pt.y+33.)*(pt.y+33.)+1.5*(d2.z-.5);
    float cheekLines=(exp(-.31*arc*arc)+.55*exp(-.42*(arc-4.)*(arc-4.)))*
      exp(-.0027*(pt.y+35.)*(pt.y+35.))*smoothstep(.43,.73,d1.z+.23*blood);
    strain+=late*(1.5*valley+1.1*fan*fade+.84*secondary+.87*cheekLines);
    // Broader, lower-contrast changes still read at phone resolution.
    float hollowX=(pt.x-43.-.28*pt.y)*.088;
    float shade=exp(-hollowX*hollowX-.0021*(pt.y+23.)*(pt.y+23.));
    alb*=1.-.26*shade*frontF*uTissue*(1.-vBeard.x);
    alb*=1.+.12*eyeBag*uTissue*frontF*(1.-lid);
    strain+=late*(1.45*cornerLine+1.6*fineLip+.24*crease*folds);
    strain*=frontF*(1.-max(lid,lipsW))*(1.-bm)*(.85+.3*d1.z)*(1.-.7*vBeard.x);
    // Keep detail tied to the neutral surface as the face speaks. Use variations
    // of the selected pigment so shadows and flecks never bleach a complexion.
    float zone=frontF*(1.-max(lipsW,lid))*(1.-bm)*(1.-vBeard.x)*smoothstep(-60.,-16.,pt.y);
    float fleck=pigment(vRest.xy*122.+vec2(5.1,1.3));
    alb*=1.-zone*late*(.44*fleck+(.5-d2.z)*.49+(.5-blood)*.34);
    float neckBand=pt.y+.006*pt.x*pt.x+1.7*sin(vRest.x*80.)+1.25*(d2.z-.5);
    float neckLines=throat*pow(.5+.5*cos(.39*neckBand),6.)*(1.-shirt);
    strain+=1.4*late*neckLines;
    // A shallow groove follows the deformed surface even when the face turns.
    vec3 dx=dFdx(vP),dy=dFdy(vP);
    vec3 slope=dx*dFdx(strain)/max(1.e-9,dot(dx,dx))+dy*dFdy(strain)/max(1.e-9,dot(dy,dy));
    vec3 reliefN=clamp(.00022*slope+pert*.18*strain*detail,vec3(-.25),vec3(.25));
    N=normalize(N+reliefN);
    Nd=normalize(Nd+.52*reliefN);
    alb*=1.-min(.58,.24*strain);
  }
  float rough=.56-.095*nose-.045*cheek-.04*fore+.14*beard+relief-.04*capillary;
  rough-=.024*nose*smoothstep(.68,.98,N.z)+.062*cheek*vAction.x;
  float shine=finish(1.) ? .10*uSpeech.y : finish(3.) ? .80+.45*uSpeech.y : uSpeech.y;
  rough=mix(rough,finish(2.) ? .36-.08*uSpeech.y+relief : .57-.27*shine-.09*coat*shine+relief,lips);
  rough=mix(rough,mix(.42,.21,uMoist)+.4*relief,moist);
  rough=mix(rough,0.32,smoothstep(0.5,1.0,margin)*(1.0-isUp)); // lower wet line
  rough=mix(rough,0.3,inner);
  rough+=(d1.w-0.5)*0.15+0.035*(1.0-detail); rough=mix(rough,0.65,bm); rough=clamp(rough+0.06*uAge,0.15,0.85);
  float specAmt=(1.-0.38*max(stz,0.))*(1.26+0.48*fore+0.33*lips+0.57*cheek+0.37*nose)*(1.-bm*0.8);
  specAmt*=mix(1.,.24+shine*(.70+1.05*coat),lips);
  specAmt=mix(specAmt,.5+1.6*uMoist,moist);
  specAmt*=1.-.93*vBeard.x;
  specAmt*=1.-.31*beard*(1.-lipsW)+.12*capillary;
  vec2 cornerUV=vec2((side-24.)/5.,vLipUV.y/3.);
  float cornerLip=exp(-dot(cornerUV,cornerUV))*frontF;
  specAmt*=1.-max(.92*cornerLip,creaseLip);
  // Nothing bright sits in the shadow under the lower lip.
  float tucked=(1.-lips*.6)*lowerLip*smoothstep(-7.,-2.2,edge)*(1.-smoothstep(.2,1.4,edge))*centre*frontF;
  specAmt*=1.-.92*tucked;
  specAmt*=(1.-0.68*socket)*(1.-.95*nostril);
  // Soften the brightest spots without flattening the cheekbone or wet line.
  float forehead=smoothstep(.012,.045,vRest.y-uEye.y)*frontF;
  specAmt*=1.-.31*nose-.17*forehead-.10*lips*(1.-shine);
  // painted scalp under hair cards
  float ax2=abs(vRest.x)/uTempleScale;
  float hair=0.;
  vec3 scalp=uHair;
  // Thin short roots in patches before they meet bare skin. Average the
  // finest fibres when they are smaller than a pixel.
  if(uHairOn>.5 && hairEdge(vRest)>-.009){
    float jitter=(vn(vRest*199.)-.5)*.003+(vn(vRest*590.)-.5)*.002;
    vec2 grown=cropped(vRest,uHairOn,jitter);
    float cover=grown.x*grown.y*mix(grown.y,1.,.35);
    float fine=mix(.5,vn(vRest*6190.+vec3(vn(vRest*1350.)*3.)),detail);
    float fleck=(fine-.5)*.55+(vn(vRest*2220.)-.5)*.093*detail;
    hair=clamp(cover+fleck*(.08+2.4*cover*(1.-cover))*smoothstep(0.,.25,cover),0.,1.);
    hair=mix(hair,sqrt(hair),.30)*(.984+.01*vn(vRest*520.));
    if(uHairOn>4.5) hair*=.52+.22*vn(vRest*420.); // Bare scalp between braids.
    scalp=(uHair*(.52+fine*.42)+.0025*fine)*mix(.7,1.15,smoothstep(.35,.65,vn(vRest*320.)));
    if(uHairOn>1.5 && uSilver>0.){
      float temple=smoothstep(.045,.07,ax2)*(1.-smoothstep(.055,.115,vRest.y));
      float salt=uSilver*(.10+.90*temple)*(.38+1.24*vn(vRest*280.));
      scalp+=vec3(.31,.30,.29)*salt*mix(.19,smoothstep(.51,.82,fine),detail);
    }
  }
  float laid=laidHairs(vRest,uSkinX.w)*(1.-hair)*.76;
  alb=mix(alb,uHair*.62,laid); rough=mix(rough,.5,laid);
  alb=mix(alb,scalp,hair); rough=mix(rough,0.7,hair); specAmt*=1.0-hair*0.85;
  // Ribbed neckline and tension folds follow the existing shoulder deformation.
  if(shirt>0.5){
    float depth=collar-vP.y;
    float rib=(1.-step(1.5,uOutfit.x))*(1.0-smoothstep(0.009,0.011,depth));
    float seam=(1.-step(1.5,uOutfit.x))*exp(-pow(abs(depth-0.0105)*850.0,2.0));
    float tension=abs(vP.x)+0.42*depth+0.006*sin(19.0*vP.x+10.0*depth)+0.003*sin(88.0*depth+vP.x*16.0);
    float fold=sin(165.0*tension+1.2*sin(75.0*tension))*smoothstep(0.05,0.12,tension)*exp(-depth*15.0);
    float stitch=exp(-pow(abs(abs(vP.x)-0.135-0.24*(vP.z+0.030))*540.,2.));
    float grain=vn(vP*vec3(950.0,520.0,900.0))-0.5;
    alb=uShirt*(0.98+0.24*grain+0.095*fold-0.12*stitch-0.17*rib-0.24*seam+rib*detail*0.14*cos(3700.0*vP.x));
    float metal=trimShirt(chest,clothAA,alb);
    rough=mix(.84,.28,metal); specAmt=mix(.23,1.25,metal);
    N=normalize(Ng+vec3(0.065*fold*sign(vP.x),0.18*seam+0.05*grain,0.0));
    Nd=N; ao=mix(1.0,ao,0.6);
  }
  vec3 wrap=mix(mix(vec3(0.58,0.30,0.20),vec3(0.42,0.28,0.22),darkS),vec3(0.06),shirt);
  wrap*=mix(uStudio.w,1.,max(shirt,hair));
  specAmt*=uStudio.z;
  float nv=clamp(dot(N,V),1e-3,1.);
  vec3 col=vec3(0.0), reflection=vec3(0.);
  vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  float sh=mix(1.0,ao,0.79);
  // Soft contact below the chin, with depth behind the knit collar.
  float jawShade=exp(-pow(abs(vP.y+0.095)*36.0,2.0))*exp(-pow(abs(vP.x)*19.0,2.0));
  sh*=1.0-0.38*jawShade*smoothstep(-0.018,0.023,vP.z)*(1.-shirt);
  sh*=1.0-0.26*exp(-abs(vP.y-collar)*430.0);
  // Contact shadow around a tongue resting on the lip and chin.
  if(uTongueAt.w>0.){
    vec2 at=(vP.xy-vec2(0.,uMouth.x))*1000., from=vec2(0.,uLipEdge+2.), to=uTongueAt.xy+vec2(0.,.6*uTongueAt.z);
    to.y=min(to.y,from.y-.1);
    vec2 axis=to-from; float t=clamp(dot(at-from,axis)/dot(axis,axis),0.,1.);
    float away=length(at-from-axis*t)-uTongueAt.z*(1.-.12*t);
    float below=(1.-smoothstep(uLipEdge-3.,uLipEdge+7.,at.y));
    sh*=1.-.52*uTongueAt.w*below*(1.-smoothstep(-2.,9.,away))*frontF*(1.-shirt);
  }
  for(int i=0;i<3;i++){
    vec3 L=Ls[i]; float ndlg=dot(Ng,L); float ndl=dot(Nd,L);
    vec3 nd=vec3(ndlg,mix(ndl,ndlg,0.6),ndl);
    vec3 d=clamp((nd+wrap)/(1.0+wrap),0.0,1.0); d=d*d*(3.0-2.0*d)*0.6+d*0.4;
    // Broaden the red channel across the light boundary of soft facial tissue.
    float scatter=(1.0-shirt)*(1.0-hair)*(1.0-bm)*(0.16+0.16*cheek+0.18*ears)*uStudio.w;
    vec3 soft=smoothstep(vec3(-0.86,-0.52,-0.38),vec3(1.12),vec3(ndlg));
    vec3 diff=alb*mix(d,soft,clamp(scatter,0.0,0.5));
    vec3 H=normalize(L+V); float nl=max(dot(N,L),0.0); float nh=max(dot(N,H),0.0);
    float F=0.028+(1.0-0.028)*pow(1.0-max(dot(H,V),0.0),5.0);
    float sp=(0.73*D_GGX(nh,rough)+0.27*D_GGX(nh,max(0.29,rough*0.68)))*V_SM(nl,nv,rough)*F*nl;
    float spec=sp*specAmt*0.76*ao*ao*mix(1.,0.44,darkS);
    // Broad key reflection on the lit side, broken up by the skin detail.
    if(i==0) spec+=0.047*specAmt*pow(nh,28.)*nl*ao*(1.-shirt)*mix(1.,0.17,darkS);
    reflection+=Cs[i]*(spec/(1.+spec*1.8))*sh;
    col+=Cs[i]*(diff*0.34+spec/(1.+spec*1.8))*sh;
  }
  // A broad studio reflection follows the moving round of each cushion.
  if(coat>0.){
    vec3 H=normalize(V+.34*L0+.34*L1);
    float facing=max(0.,dot(filmN,H));
    float gloss=coat*(.03+.55*shine+.62*shine*shine)*(.62*pow(facing,mix(9.,20.,min(shine,1.)))+1.25*pow(facing,mix(30.,130.,min(shine,1.))))*(finish(3.)?1.75:1.)*ao*uStudio.z;
    vec3 highlight=vec3(.40,.365,.40)*gloss*keyTint();
    if(finish(2.)){
      // Metallic pigment reflects its own colour and leaves the turns dark.
      vec3 foil=mix(uLip.rgb,vec3(dot(uLip.rgb,vec3(.33))),.12)*1.5+.045;
      float sheen=.95*pow(facing,7.)+1.5*pow(facing,34.);
      float fleck=.72+.56*vn(vNeutral*7.5);
      col*=mix(1.,.62,lips*uLip.a);
      highlight=highlight*.35+foil*sheen*fleck*lips*uLip.a*ao*uStudio.z*keyTint()*(.55+.45*coat);
    }
    reflection+=highlight;
    col+=highlight;
  }
  // Warm reflected light at the jaw, with less sky fill in occluded areas.
  float bounce=max(0.0,-dot(Nd,uUp));
  col+=alb*(hemi(Nd)*0.32+vec3(0.085,0.042,0.024)*bounce)*ao*ao;
  float sideFill=max(0.,dot(Nd,L2))*(1.-nv)*(1.-shirt)*(1.-hair)*ao;
  col+=alb*vec3(.32,.21,.14)*sideFill*uStudio.x;
  // The softbox grazes the temple and cheekbone on the key side.
  float graze=pow(1.-nv,2.)*max(0.,dot(Nd,L0))*(1.-shirt)*(1.-hair)*ao;
  col+=vec3(.16,.106,.072)*graze*uStudio.z*smoothstep(-.038,.002,vRest.y);
  // Warm transmitted rim light follows thin tissue instead of brightening the whole nose.
  float earRim=ears*smoothstep(0.071,0.083,ax2)*(1.-smoothstep(0.026,0.042,vRest.y))*(1.-hair);
  float thin=earRim*0.95+nose*0.24+margin*0.12;
  float through=pow(max(dot(-V,L2),0.0),2.0)*(1.0-smoothstep(-0.5,0.62,dot(Nd,L2)));
  col+=base*vec3(1.0,0.32,0.19)*thin*through*0.88*(1.0-shirt)*uStudio.w;
  // The jaw faces the neck here. Limit the sky reflection at glancing
  // angles so an occluded fold doesn't turn into a bright contour.
  float jawOcclusion=smoothstep(-.126,-.095,vRest.y)*(1.-smoothstep(-.033,.008,vRest.y))
                    *smoothstep(-.021,.008,vRest.z)*(1.-smoothstep(.073,.097,vRest.z));
  float Fr=0.028+0.972*pow(1.0-nv,5.0)*(1.-.94*jawOcclusion);
  vec3 R=reflect(-V,N); col+=hemi(R)*Fr*0.3*ao*ao*specAmt*(1.0-rough*0.6);
  col+=vec3(0.74,0.59,0.52)*pow(1.0-nv,3.0)*0.043*ao*(1.0-hair)*(1.-cornerLip)*(1.-.95*tucked)*(1.-jawShade)*(1.-.92*jawOcclusion);
  col*=1.-.28*creaseLip;
  col*=mix(1.0,clamp(1.0-max(cav,0.0)*1.2,0.4,1.0),0.6);
  col*=mix(0.45,1.0,smoothstep(-0.29,-0.15,vP.y));
  // Measure in millimetres on the resting mesh so the trail follows the cheek through expressions.
  if(uCry>0.){
    vec2 q=vec2(abs(vRest.x)-uEye.x,uEye.y-vRest.y)*1000.;
    float rightSide=step(0.,vRest.x);
    float clock=max(0.,uCry-.36-rightSide*.83);
    float phase=mod(clock,3.8+rightSide*.51);
    float travel=smoothstep(.85,3.52,phase);
    float startY=uEyeR*360.;
    float y=q.y-startY;
    float x=q.x+3.2-4.7*sin(clamp(y*.041,0.,2.9))-.055*y;
    float progress=travel*(55.+rightSide*6.);
    float aa=clamp(footprint*450.,.12,1.1);
    float fade=smoothstep(.0,.65,phase)*(1.-smoothstep(2.94,3.72,phase));
    float lane=1.-smoothstep(.54,1.14+aa,abs(x));
    float track=lane*smoothstep(-1.,1.,y)*(1.-smoothstep(progress,progress+1.,y));
    float line=y+.018*q.x*q.x;
    float rim=exp(-line*line*.68)*(1.-smoothstep(6.,13.,abs(q.x)));
    vec2 uv=vec2(x,y-progress)/vec2(2.2,3.45);
    uv.x*=1.-.32*clamp(uv.y,-1.,1.);
    float r=length(uv);
    float bead=1.-smoothstep(.8,1.+aa*.5,r);
    float glint=exp(-16.*dot(uv+vec2(.32,.28),uv+vec2(.32,.28)));
    float edgeLight=exp(-28.*(r-.76)*(r-.76))*smoothstep(-.28,.74,uv.y);
    float skinMask=frontF*(1.-hair)*(1.-lips)*smoothstep(.024,.052,vRest.z);
    float water=fade*skinMask;
    col*=1.-water*(.23*track+.36*bead);
    col+=vec3(.66,.84,1.)*skinMask*(.092*rim*smoothstep(0.,.8,uCry)
      +fade*(track*(.026+.115*exp(-5.*(x+.49)*(x+.49)))+bead*(.048+2.1*glint+.44*edgeLight)));
  }
  // Preserve highlight detail on lighter complexions and open the toe on deep skin.
  float exposure=0.65+0.92*exp(-lumS*10.);
  col=aces(max(col,vec3(0.))*mix(exposure,0.92,shirt));
  vec3 lit=inspectLayer(vP.x,fxA(pow(col,vec3(1.0/2.2))),N,alb,sh,reflection);
  if(uParts>0.){
    // Skin, clothing and painted details share the same mesh.
    float groom=max(max(hair,bm),max(beardArea,vBeard.x));
    vec3 tint=mix(partHead,partHair,smoothstep(.18,.62,groom));
    tint=mix(tint,partMouth,lips);
    lit=partTint(lit,mix(tint,partBody,shirt));
  }
  o=vec4(lit,1.);
}`;

export const HAIR_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aT; layout(location=2) in vec2 aUV; layout(location=3) in vec2 aM;
layout(location=4) in vec3 aB; layout(location=5) in vec3 aQ; layout(location=6) in vec3 aW; layout(location=7) in vec3 aBend; uniform mat4 uVP; uniform mat4 uM;
uniform mat4 uMb; uniform mat4 uHeadToBody; uniform float uLong;
uniform vec3 uSway, uTrail, uSwing, uShift, uUp; uniform float uSwayAmt;
${CHEEK_AIR}out vec3 vP; out vec3 vT; out vec2 vUV; flat out vec2 vM; out vec3 vLock; out vec4 vAcross; out vec3 vRest; out vec3 vBend; out float vRoot;
void main(){vec3 p=aP;
  vLock=vec3(max(0.,aW.x),aW.y/clamp(.21*aW.z,1.,52.),abs(aUV.x));
  // Both edges of a scalp ribbon sit either side of its guide, so their
  // difference gives the direction across the lock. w is mm to the tip.
  vec3 across=aP-aB;
  vAcross=vec4(across*inversesqrt(max(dot(across,across),1e-20))*sign(aUV.x),aW.y);
  vRest=aP; vBend=aBend; vRoot=aW.z-aW.y;
  // Scalp ribbons use aB for the centreline and aQ for the rest tip.
  // Compute motion on that guide, never separately on its two edges.
  float freeHair=step(-0.5,aM.y)*(1.-step(1.5,aM.y));
  vec3 guide=aB;
  float arc=1.-aW.y/max(aW.z,.001);
  float t=mix(aUV.y,arc,freeHair*.67), outer=clamp(aM.y,0.,1.);
  float hanging=1.-smoothstep(-.105,.065,guide.y);
  float lengthWeight=uLong*(1.-smoothstep(-.233,.018,aQ.y));
  float opens=smoothstep(.11,.48,t);
  float weight=t*mix(t,1.,.39)*opens*uSwayAmt*freeHair;
  weight*=mix(1.,.38+1.04*hanging,uLong);
  // Related tips move together. Shorter face-framing pieces recover first.
  float lock=sin(83.*aQ.x+52.*aQ.z+.012*aW.z);
  float delay=smoothstep(.26,.89,t)*(.61+.18*lock+.17*outer);
  vec3 turn=mix(uSway,uTrail,delay);
  float swing=lengthWeight*smoothstep(.3,.93,t)*(.61+.24*lock+.14*outer);
  turn=mix(turn,uSwing,swing);
  vec3 arm=guide-vec3(0.,.041,0.);
  arm.y=max(arm.y,-.145);
  float stiffness=.89+.13*lock+.15*outer+.07*aM.x;
  vec3 lag=(uShift*(.68+.56*lengthWeight)-cross(turn,arm))*stiffness;
  // Compression on a downbeat bows a hanging lock away from the neck.
  // Suppress vertical stretching and let neighbouring tips recover in order.
  float freeEnd=lengthWeight*smoothstep(.22,.85,t);
  lag.xz+=arm.xz*(uShift.y*5.8+turn.z*.17*lock)*freeEnd;
  lag.y*=1.-.37*freeEnd;
  // Gravity keeps hanging ends closer to vertical during a held head tilt.
  // The world up vector is already expressed in head space for lighting.
  lag+=(vec3(0.,1.,0.)-uUp)*(.009+.062*lengthWeight)*hanging*uLong;
  lag.xz+=arm.xz*turn.y*turn.y*(2.2+1.5*outer)*hanging;
  lag.y+=min(.004,dot(lag.xz,lag.xz)*8.)*t;
  lag*=min(1.,.026/max(length(lag),1e-6));
  p+=weight*lag;
  // Take the push from the guide so both edges of a ribbon move together.
  vec3 pushed=hairAir(guide);
  p+=pushed;
  // Blend into torso space as hanging guides reach the shoulders. The
  // front and back follow different depths of the bust during head turns.
  vec4 world=uM*vec4(p,1.);
  // Use the rest guide, not the individual edges of the ribbon, for
  // the head/torso weights and the side of the collar it rests on.
  if(uLong>0.5 && freeHair>0.5 && guide.y < -0.018){
    float fall=smoothstep(.018,.19+.018*lock,-guide.y);
    vec3 q=mix((uHeadToBody*vec4(p,1.)).xyz,p,(.66-.075*outer)*fall);
    float side=smoothstep(0.085,0.17,abs(q.x));
    float collar=-q.y-.122;
    float chest=.023+.25*(collar+sqrt(collar*collar+.00054))-.03*side;
    float back=0.099+0.019*smoothstep(0.10,0.187,-q.y)-0.014*side;
    // A lock passing the ear can cross z=0. Keep the whole contact
    // region on the shoulder chosen by its tip.
    float dir=aQ.z>=0.?1.:-1.;
    float depth=mix(back,chest,step(0.,aQ.z))+.002*aM.x+.0065*outer;
    // Soft contact avoids a hard shelf where the locks touch fabric.
    float gap=depth-dir*q.z;
    float shoulder=smoothstep(.062,.115,abs(guide.x));
    float contact=smoothstep(.032,.136+.023*shoulder,-q.y)*smoothstep(.018,.103,-guide.y);
    q.z+=dir*contact*0.5*(gap+sqrt(gap*gap+.00032));
    world=uMb*vec4(q,1.);
  }
  vP=p;vT=aT+weight*(lag*6.-cross(turn,aT));
  if(dot(pushed,pushed)>0.) vT+=(hairAir(guide+aT*.004)-pushed)*250.;
  vUV=aUV;vM=aM;gl_Position=uVP*world;}`;

export const HAIR_FS = /* glsl */ `#version 300 es
precision highp float;
in vec3 vP; in vec3 vT; in vec2 vUV; flat in vec2 vM; in vec3 vLock; in vec4 vAcross; in vec3 vRest; in vec3 vBend; in float vRoot; uniform vec2 uRoots; uniform vec3 uRootHair; uniform float uGloss;
uniform vec3 uCam; uniform vec3 uHair; uniform sampler2D uStr; uniform float uSolid; uniform vec4 uHi; uniform float uLong; uniform float uFringe; uniform float uGrey; out vec4 o;
${NOISE}
// 1.25.15 two-lobe strand highlight: sin^128 (R, tight, white) and sin^32 (TRT, broad, pigment tinted) by squaring, no pow()
vec2 lobes(float r,float trt){vec2 b=max(vec2(0.0),1.0-vec2(r*r,trt*trt)); b*=b; b*=b; b*=b; b*=b; b.x*=b.x; b.x*=b.x; return b;}
void main(){
  float t=vUV.y, x=.5+.5*vUV.x/max(.0001,vLock.z);
  // Close up, bend the strands inside each straight quad along the curve
  // through its midpoints, so a turn in the ribbon does not show as a kink.
  float resolved=1.-smoothstep(.6,1.2,fwidth(x)*max(2.,vLock.x*3.65));
  float joint=vBend.z, away=1.-2.*joint;
  float sag=(joint<.5 ? vBend.x/max(1.-joint,.001) : vBend.y/max(joint,.001))*away*away;
  x-=resolved*clamp(1000.*sag/max(vLock.z,.0001),-.3,.3);
  float under=1.0-step(-0.5,vM.y), pinned=step(1.5,vM.y), layer=clamp(vM.y-2.0*pinned,0.0,1.0);
  float lc=uLong*(1.0-under);
  float loose=uLong*(1.-pinned)*(1.-under);
  // An irregular parting within each lock, stable under motion. Use more
  // of the atlas for short hair and keep coverage through hanging sections.
  float seed=vM.x, drift=sin(8.0*t+seed*31.0);
  float u=x+0.029*drift+0.014*sin(t*14.0+seed*17.0);
  float tv=t*mix(0.77,0.43,lc)+0.09*seed;
  // A broad ribbon spans many fibres. Reserve a smaller, more legible
  // portion of the atlas for the narrower top locks.
  float density=mix(.41+.26*seed, .38-.23*layer+.08*seed, loose);
  vec4 s=texture(uStr,vec2(u*density+seed*1.71,tv));
  // Keep each fibre attached to its rest curve. Width and distance are
  // measured in mm, so shorter cuts get proportionally shorter splits.
  // At a distance, integrate the gaps instead of sampling subpixel lines.
  float count=max(2.,vLock.x*3.65);
  float strand=u*count+seed*23.;
  float footprint=fwidth(strand);
  float detail=(1.-smoothstep(.28,1.1,footprint));
  // Neighbouring fibres wander a fraction of a millimetre along their
  // length. Parallel lines read as the teeth of a comb at close range.
  if(detail>0.){
    float lane=strand*.37, laneId=floor(lane), laneMix=fract(lane);
    laneMix*=laneMix*(3.-2.*laneMix);
    vec2 phase=vec2(h3(vec3(laneId,seed*29.,3.1)),h3(vec3(laneId+1.,seed*29.,3.1)));
    vec2 wander=sin(vAcross.w*(.19+.2*phase)+phase*43.);
    strand+=.5*mix(wander.x,wander.y,laneMix);
  }
  float id=floor(strand);
  float n=h3(vec3(id,seed*79.,5.7));
  // Keep a coarser split after the fine fibres become subpixel, especially
  // where the lock narrows over fabric. Each group has its own end length.
  float group=(u+.027*drift)*max(2.,2.5*sqrt(vLock.x))+seed*13.;
  float bundle=h3(vec3(floor(group),seed*41.,2.3));
  float groupAA=clamp(fwidth(group)*.54,.02,.46);
  float groupEdge=abs(fract(group)-.5);
  float aa=clamp(.53*footprint,.012,.48);
  float border=min(u,1.-u);
  float margin=min(x,1.-x);
  float edge=smoothstep(.024,.22,border)*smoothstep(0.,.046,margin);
  float end=vLock.y;
  float finish=.05+.52*bundle+.26*n+.21*(1.-edge);
  float reach=clamp(1.48*edge+.16-.37*bundle,0.,1.);
  // At the closest zoom a real hair is about a pixel wide, so each split
  // is the smallest strand that can be drawn. Thin the strands there and
  // let the ribbons behind show between them. Hair then has depth, and
  // two ribbons that cross blend strand by strand instead of along a line.
  float near=(1.-smoothstep(.25,.75,footprint));
  // Strands under two pixels apart would shimmer if they were thinned.
  float open=(1.-smoothstep(.3,.55,footprint));
  // Keep every drawn strand at least a pixel and a half wide. Narrower
  // lines break into dashes as they cross the pixel grid.
  float thickness=max((.16+.19*n+.28*edge)*mix(1.,.62,open),.75*footprint*open)*smoothstep(0.,.19,end-finish);
  // Evenly spaced strands over evenly spaced strands make a moire. Shift
  // each one within its own space and leave a few out.
  float shift=open*(2.*fract(n*23.7)-1.)*clamp(.5-thickness-aa,0.,.22);
  float across=fract(strand)-.5-shift, radius=abs(across);
  float thread=1.-smoothstep(thickness-aa,thickness+aa,radius);
  thread*=smoothstep(-.08,.08,reach-n)*smoothstep(-.015,.04,end-finish);
  thread*=mix(1.,step(.13,fract(n*41.3)),open);
  thread*=smoothstep(0.,.042,margin);
  float loneHair=step(1.1,vM.y)*(1.-step(1.5,vM.y))*uLong;
  // A flyaway too narrow to split is shaded as one round hair.
  float single=loneHair*(1.-near)*(1.-smoothstep(.1,.36,fwidth(x)));
  // Position across the round strand, and how far it faces the viewer.
  float roundX=0., roundness=1., hairCover=1.;
  if(near>0.){
    float span=max(mix(thickness,.36,loneHair),.06);
    roundX=clamp(across/span,-1.,1.);
    roundness=sqrt(1.-roundX*roundX);
    // A phone at full zoom has room for three hairs in each strand.
    float finer=1.-smoothstep(.1,.18,footprint);
    if(finer>0.){
      float third=(.5+.5*roundX)*3., sx=fract(third)*2.-1.;
      float pick=h3(vec3(id*3.+floor(third),seed*53.,1.9));
      float reach_=.66+.3*fract(pick*37.3), soft=clamp(3.*footprint/span,.03,.9);
      float kept=(1.-smoothstep(reach_-soft,reach_+soft,abs(sx)))*step(.16,pick);
      roundness=mix(roundness,sqrt(max(0.,1.-sx*sx/(reach_*reach_)))*(.74+.52*pick),finer);
      roundX=mix(roundX,sx/reach_,finer);
      hairCover=mix(1.,kept,finer);
    }
    // Flyaways separate into their own strands.
    hairCover*=mix(1.,1.-smoothstep(span-aa,span+aa,radius),open*loneHair);
  }
  float dense=1.-smoothstep(0.05,0.82,layer);
  float coverage=mix(s.r*mix(1.27,1.65,lc),1.04,dense*mix(0.21,0.97,lc));
  coverage=mix(coverage,.12+1.08*s.r,loose*layer);
  // Retain a continuous core along exposed locks as atlas gaps shrink.
  float core=1.-smoothstep(.06,.42,abs(x-.5));
  coverage=max(coverage,uLong*(1.-under)*core*(.66-.23*layer));
  float tip=smoothstep(.04,.92,end+.27*(s.g-.63));
  float gap=end-.13-.58*bundle-.18*(1.-edge);
  float width=smoothstep(-.03,.38,gap)*(.33+.4*edge);
  float tuft=(1.-smoothstep(width-groupAA,width+groupAA,groupEdge))*smoothstep(-.03,.06,gap);
  float grouped=mix(tuft,tip,smoothstep(.14,.44,groupAA));
  float intact=clamp(coverage,0.,1.)*edge*grouped;
  float a=mix(intact,thread,detail)*smoothstep(0.,mix(.027,.08,pinned),t);
  // Diffuse the hard scalp ends of the swept-up cuts.
  float rootStart=.06*bundle+.065*n;
  a*=mix(1.,smoothstep(rootStart,rootStart+.17,t),pinned);
  a*=mix(1.,smoothstep(rootStart,rootStart+.30,t)*(1.-smoothstep(.65,1.,t)),under);
  a*=mix(1.,0.66,step(1.1,vM.y)*(1.-pinned));
  // Narrow flyaways behave as single fibres. Atlas gaps here produced
  // isolated dots on light backgrounds as the head moved.
  float wisp=loose*step(1.1,vM.y);
  float taper=1.-smoothstep(.81,1.,t);
  float thin=smoothstep(.03,.26,margin)*smoothstep(.0,.14,t)*taper;
  a=mix(a,thin,wisp);
  // Fine hairs along the forehead fade in gradually from the visible skin.
  float fine=wisp*step(1.29,vM.y);
  a*=mix(1.,.34+.27*smoothstep(.1,.68,t),fine);
  // The fringe is already tapered in geometry. Keep its thin strands
  // continuous instead of punching holes through them with the atlas.
  float bangs=loose*step(1.4,vM.y);
  a=mix(a,(.81+.19*seed)*thin,bangs);
  a*=hairCover;

  if(a<0.12) discard;
  if(uSolid>0.5){ o=vec4(0.0,0.0,0.0,smoothstep(0.12,0.45,a)); return; }   // 1.25.10: soft alpha (blended "over") so strand edges never add light over the page
  vec3 V=normalize(uCam-vP); vec3 T=normalize(vT);
  // Shade each strand as a round fibre and move tone and highlights from
  // the ribbon to its strands. This runs only for fragments that are drawn.
  float hairTone=1., hairGloss=1., hairTilt=0.;
  float tone=fract(seed*17.37+0.13), depthTone=layer, ends=1.;
  if(near>0.){
    hairTone=mix(1.,1.22*(.38+.62*roundness),open);
    hairGloss=mix(1.,1.5*roundness*roundness,open);
    hairTilt=.8*open*roundX;
    tone=mix(tone,fract(n*7.13+tone*3.1),near);
    // Inner and outer ribbons share more of one range of tones close up.
    // The step between them otherwise draws the outline of every ribbon.
    depthTone=clamp(mix(layer,.62,.45*near)+near*(fract(n*5.3+.21)-.5)*.6,0.,1.);
    ends=mix(1.,2.*fract(n*9.7+.4),near);
    // Locks a few millimetres wide, placed in the unanimated head rather
    // than on a ribbon, so the shading carries across overlapping ribbons.
    float hang=uLong*(1.-step(1.5,vM.y))*smoothstep(.6,.93,-T.y);
    if(hang>0.){
      float valley=smoothstep(.2,.62,vn(vec3(vRest.x*230.,vRest.y*21.,vRest.z*230.)));
      hairTone*=mix(1.,.6+.5*valley,near*hang);
      hairGloss*=mix(1.,.35+.95*valley,near*hang);
    }
  }
  if(single>0.){
    float fx=2.*x-1., curve=sqrt(max(0.,1.-fx*fx));
    hairTone=mix(hairTone,1.3*(.4+.6*curve),single);
    hairGloss=mix(hairGloss,1.9*curve*curve,single);
    hairTilt=mix(hairTilt,.8*fx,single);
  }
  // Flatten the lighting response of adjacent fibres hanging in the
  // same lock. Individual pigments and glints still use the atlas.
  T=normalize(mix(T,vec3(0.,-1.,0.),mix(.27,.62,near)*loose*smoothstep(.74,.98,-T.y)));
  vec3 head=vP-vec3(0.0,0.035,-0.008); vec3 N=head-T*dot(head,T);
  N=dot(N,N)<1e-8?cross(T,abs(T.y)<0.9?vec3(0.0,1.0,0.0):vec3(1.0,0.0,0.0)):N; N=normalize(N);
  // Each hair turns its lit side to the key, like a fine cylinder.
  N=normalize(N+vAcross.xyz*hairTilt);
  // Mip-filtered fibre pigment avoids a repeating comb pattern. Recessed
  // strands stay shaded, with lighter, warmer ends on the surface locks.
  // The atlas is far below this resolution close up. Fade its stretched
  // streaks to their mean as the single hairs take over.
  float fiber=mix(s.g,.63,.85*near), cn=tone;
  fiber+=loose*(clamp(.59+2.35*(fiber-.63),.08,1.1)-fiber);
  float ridge=clamp(1.-abs(2.*u-1.),0.,1.);
  float breakup=(0.46+0.87*fiber)*(0.75+0.44*cn);
  float shade=(0.50+0.81*fiber)*(0.76+0.48*cn)*(0.72+0.39*mix(ridge,.5,near))*hairTone;
  shade*=mix(1.,(.64+.47*mix(s.r,.56,.85*near))*(.99+.10*drift),loose);
  // Subpixel fibres merge into the parent lock at a distance.
  float filament=sin(51.*u+seed*71.+.7*drift);
  float resolvedLock=1.-smoothstep(.025,.105,fwidth(u));
  // Break up broad highlights along irregular fibres rather than stripes.
  float silk=loose*(1.-.68*wisp);
  float variation=detail*(1.-wisp)*(mix(.68,.3,near)*(n-.5)+.36*(bundle-.5));
  shade*=1.+lc*.09*filament*resolvedLock+.55*variation;
  breakup*=1.+silk*.14*resolvedLock*filament+variation;
  float root=mix(0.53,1.0,smoothstep(0.0,mix(0.5,0.33,lc),t))*mix(0.62,1.0,depthTone);
  root*=mix(1.,(.51+.49*smoothstep(.03,.43,t))*(.72+.28*depthTone),loose);
  // Keep enough light on the crown to see fibres turning out of the part.
  root=mix(root,sqrt(root),silk*.68);
  // Feather dye inside each lock, with darker roots and intermittent
  // threads of the base colour even on a bright streak.
  float streak=smoothstep(0.52,0.96,fract(seed*7.31));
  // Colour a soft section along each guide. Keep dye off the finest
  // flyaways so they don't break into bright dots at portrait scale.
  float section=smoothstep(.04,.44,t+.09*drift);
  float shortDye=(.19+.81*smoothstep(.02,.58,t))*smoothstep(.12,.82,ridge)*(.22+.58*smoothstep(.48,.92,fiber));
  float longDye=(.14+.86*section)*(.19+.46*ridge)*(.52+.34*fiber)*(1.-.72*wisp);
  float dye=uHi.w*streak*(1.-under)*mix(shortDye,longDye,loose);
  vec3 pigment=mix(sqrt(uHair),sqrt(uHi.rgb),dye);
  // Colour stops short of the scalp where the natural hair has grown in.
  float grown=uRoots.x*(1.-(1.-under)*smoothstep(uRoots.y*.35,uRoots.y,vRoot+11.*(n-.5)+7.*(bundle-.5)));
  pigment=mix(pigment,uRootHair,grown);
  // Silver on the long guides starts beside the ears. Keep each strand stable through turns.
  if(uGrey>0.){
    float temple=smoothstep(.044,.078,abs(vRest.x))*(1.-smoothstep(.032,.105,vRest.y));
    float grey=uGrey*(.23+.72*temple)*(.35+.65*smoothstep(.25,.8,fract(17.31*seed)));
    pigment=mix(pigment,vec3(.82,.80,.77),grey);
  }
  vec3 base=pigment*pigment;
  vec3 alb=base*shade*root*mix(1.,0.75,under);
  float lightHair=smoothstep(0.06,0.63,dot(uHair,vec3(0.27,0.62,0.11)));
  // Scattering in pale hair softens saturation. Retain shaded roots even
  // where the tone mapper would otherwise turn the whole lock gold.
  alb=mix(alb, mix(alb,vec3(dot(alb,vec3(0.30,0.59,0.11))),0.32)*
    (0.28+0.39*depthTone)*(0.65+0.4*root),lightHair);
  // Pale fibres scatter light into the darker roots beneath each part.
  alb+=base*loose*lightHair*(.09-.07*depthTone)*(1.-.65*section);
  alb*=1.+vec3(0.19,0.13,0.08)*smoothstep(0.53,1.,t)*lc*ends;
  float j=(fiber-0.5)*0.088+(cn-0.5)*0.12+0.042*drift;
  vec3 TR=normalize(T+N*(0.085+j)), TT=normalize(T+N*(-0.155+j*1.4));   // opposite shifts split the two peaks along the strand
  vec3 tint=mix(vec3(0.02),base*1.3,0.92);   /* TRT tint keeps the hair's own depth, not the lifted sqrt */
  float sm=smoothstep(0.22,0.78,a)*mix(0.55,1.0,depthTone)*mix(1.0,0.12,under)*mix(1.0,0.72,lc)*root*hairGloss;
  float shine=.020+loose*(.007+.029*smoothstep(.05,.47,base.r));
  // Round the reflection across the lock while keeping the fine glints
  // aligned with its tangent as the head turns.
  shine+=loose*(.012+.033*ridge*ridge)*(.38+.62*depthTone)*(1.-.78*wisp);
  shine+=lc*(.013+.016*ridge)*(.8+.2*filament*resolvedLock)*(1.-.7*wisp);
  vec3 col=vec3(0.0), reflection=vec3(0.); vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  for(int i=0;i<3;i++){ vec3 L=Ls[i]; vec3 H=normalize(L+V); float vis=clamp(dot(N,L)*0.5+0.5,0.0,1.0);
    vec2 lb=lobes(dot(TR,H),dot(TT,H));
    vec3 sp=(vec3(shine*lb.x*breakup)+tint*(0.22*lb.y*breakup)*(1.-0.47*lightHair))*uStudio.z*uGloss;
    reflection+=Cs[i]*sp*vis*sm;
    col+=Cs[i]*(alb*vis*0.26+sp*vis*sm);
  }
  // Low grazing scatter separates dark flyaways from the underlying locks.
  float grazing=pow(1.0-clamp(abs(dot(N,V)),0.,1.),3.);
  col+=(0.006+0.17*alb)*grazing*root*(1.-under);
  // Break the rim into individual reflections on dark, tightly swept locks.
  float rim=grazing*max(0.,dot(N,L0))*root*pinned*(.30+.70*layer)*(1.-lightHair);
  col+=vec3(.14,.103,.073)*rim*(.25+.75*fiber)*uStudio.z;
  // Broad skylight between the two narrow strand reflections.
  float sky=1.-abs(dot(T,normalize(V+vec3(0.,.9,.4))));
  col+=vec3(.018,.019,.024)*(uFringe>1.5?.5:1.)*lc*root*(.32+.68*sky*sky)*(.53+.47*fiber);
  float sheen=(.42+.58*sky*sky)*(.64+.36*fiber)*(.64+.36*ridge)*min(1.,uGloss);
  // A silk press reads as black with one bright band, so it skips most haze.
  float haze=uFringe>1.5?.34:1.;
  col+=vec3(.022,.023,.029)*haze*silk*sheen*(.36+.64*root)*(1.-lightHair);
  // Diffuse bounce keeps the inner lengths legible in dark hair.
  col+=vec3(.009,.007,.006)*haze*silk*(.4+.6*fiber)*(1.-lightHair)*smoothstep(.24,.61,t);
  // Light transmitted through fine isolated hairs over the forehead.
  col+=vec3(.045,.032,.026)*bangs*(.42+.58*seed)*smoothstep(.22,.82,t);
  // Scattered light from the scalp between the two banks of roots.
  float part=uFringe>1.5 ? abs(vP.x) : abs(vP.x+.006-.035*vP.z-.00082*sin(vP.z*120.));
  float line=(1.-smoothstep(.0004,.0027,part))*smoothstep(.123,.143,vP.y);
  col+=vec3(.056,.033,.027)*line*min(1.,uFringe)*loose*(.32+.68*fiber);
  col+=alb*hemi(N)*0.37;
  col=aces(col);
  vec3 lit=inspectLayer(vP.x,fxA(pow(max(col,vec3(0.0)),vec3(1.0/2.2))),N,alb,root*shade,reflection);
  o=vec4(partTint(lit,partHair),a);
}`;

export const EYE_VS = /* glsl */ `#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uVP; uniform mat4 uM; uniform vec3 uC; uniform float uR; out vec3 vL; out vec3 vW;
void main(){vL=aP; vW=uC+aP*uR; gl_Position=uVP*uM*vec4(vW,1.0);}`;

export const EYE_FS = /* glsl */ `#version 300 es
precision highp float; uniform float uAlloy; in vec3 vL; in vec3 vW; uniform vec3 uCam; uniform vec3 uIris; uniform float uSide; uniform mat3 uGaze; uniform vec2 uLid; uniform float uIrisS; uniform float uCry; out vec4 o;
${NOISE}
void main(){
  vec3 n0=normalize(vL); vec3 V=uGaze*normalize(uCam-vW); vec3 n=uGaze*n0;
  float IRIS=0.443*uIrisS;
  float rr=length(n.xy);
  float corneaM=(1.-smoothstep(IRIS-0.02,IRIS+0.03,rr))*step(0.0,n.z);
  vec3 Nc=normalize(n+vec3(0,0,0.55)*corneaM);
  vec3 rd=refract(-V,Nc,1.0/1.376);
  float t=(0.86-n.z)/min(rd.z,-0.05);
  vec2 ip=(n.xy+rd.xy*max(t,0.0)*0.6)/IRIS;
  float ir=length(ip); float ang=atan(ip.y,ip.x);
  float pupil=.375;
  // Long fibres split at the collarette and blend into the iris
  // as they become smaller than a pixel.
  float px=length(fwidth(ip));
  float spokes=vn(vec3(ang*14.,ir*3.2,uSide*6.));
  float fib=vn(vec3(ang*42.+spokes,ir*6.,uSide*5.))*.62+vn(vec3(ang*83.,ir*13.,2.))*.38;
  fib=mix(fib,.5,smoothstep(.03,.17,px));
  float value=dot(uIris,vec3(0.24,0.65,0.11));
  vec3 iris=mix(uIris,vec3(value),.50)*mix(.39,1.29,fib);
  iris*=1.-.36*smoothstep(.07,.32,value);
  iris+=vec3(0.026,0.012,0.004)*fib*(1.-smoothstep(0.03,0.14,uIris.r));
  float collar=ir-.56-.19*(spokes-.5)-.105*(fib-.5);
  iris=mix(iris,vec3(.175,.09,.036),.52*(1.-smoothstep(-.08,.085,collar))*smoothstep(pupil,pupil+.08,ir)*fib);
  float ring=1.-smoothstep(.012,.062,abs(collar));
  iris*=.67+.48*spokes+.19*ring;
  iris*=.78+.39*smoothstep(-.5,.6,-ip.y);
  // Warm light reaches the lower iris below the shadow of the upper lid.
  float transmitted=smoothstep(pupil+.04,pupil+.16,ir)*(1.-smoothstep(.72,.92,ir));
  iris+=vec3(.031,.013,.004)*transmitted*smoothstep(.0,.63,-ip.y)*(1.-smoothstep(.04,.14,value))*fib;
  iris*=mix(1.,.16,smoothstep(.78,.975,ir+.036*(spokes-.5)));
  float aa=.018+.37*px;
  iris=mix(iris,vec3(.005,.004,.003),1.-smoothstep(pupil-aa,pupil+aa,ir));
  vec3 sclera=vec3(.319,.288,.258)*mix(1.,.83,fbm(n*12.));
  float edge=smoothstep(.35,.91,abs(uAlloy>.5 ? n.x : n0.x));
  float vessels=vn(vec3(n.xy*vec2(6.,28.),3.7*uSide));
  sclera*=1.-vec3(.07,.26,.23)*edge*(.72+.8*smoothstep(.61,.84,vessels));
  sclera*=1.-.24*edge;
  if(uAlloy>.5){
    // Radial vanes sit inside a dark limbal ring and a narrow polished bezel.
    float dial=(.5+.5*cos(ang*40.))*(1.-smoothstep(.04,.15,px));
    vec3 optic=vec3(.028,.18,.41)*(.12+1.05*fib+.57*dial)*(.79-.58*ip.y);
    optic+=vec3(.051,.25,.55)*(1.-smoothstep(.01,.062+aa,abs(ir-.58)));
    optic*=1.-.93*smoothstep(.73,.89,ir);
    optic+=vec3(.58,.79,.92)*(1.-smoothstep(.01,.048+aa*.45,abs(ir-.94)));
    iris=mix(vec3(.001,.004,.008),optic,smoothstep(.445-aa,.445+aa,ir));
    sclera=vec3(.54,.62,.71)*mix(1.,.73,edge);
  }
  float irisM=(1.-smoothstep(.955-aa,1.045+aa,ir))*step(0.,n.z);
  vec3 alb=mix(sclera,iris,irisM);
  vec3 col=vec3(0.0), reflection=vec3(0.); vec3 Ls[3]=vec3[3](L0,L1,L2); vec3 Cs[3]=vec3[3](C0*keyTint(),C1*uStudio.x,C2);
  for(int i=0;i<3;i++){vec3 L=uGaze*Ls[i]; float ndl=max(dot(n,L)*0.6+0.4,0.0);
    vec3 H=normalize(L+V); float nh=max(dot(Nc,H),0.0);
    float F=0.025+0.975*pow(1.0-max(dot(H,V),0.0),5.0);
    // A finite softbox reflection survives subpixel eye motion.
    float sp=(.12*smoothstep(.998,.9999,nh)+F*.55*pow(nh,75.))*uStudio.z;
    reflection+=Cs[i]*sp;
    col+=Cs[i]*(alb*ndl*0.3+vec3(sp));}
  col+=alb*hemi(n0)*0.3;
  float nv=max(dot(Nc,V),0.0); col+=hemi(transpose(uGaze)*reflect(-V,Nc))*(0.025+0.975*pow(1.0-nv,5.0))*0.45;
  // lid shadow onto the eyeball (upper lid casts most), corners
  // Shadows stay attached to the lids while the iris changes direction.
  float arc=n0.x*n0.x;
  float upper=n0.y+0.53*uLid.x-0.13*uLid.y+0.42*arc;
  float occ=smoothstep(-.018,.32,upper)*.84+smoothstep(.45,.98,abs(n0.x))*.26;
  occ+=.35*(1.-smoothstep(-.48,-.18,n0.y-.22*arc));
  occ=clamp(occ,0.,.88);
  // Small inner corner and lid shadow stay fixed in socket space.
  float corner=smoothstep(.52,.79,-uSide*n0.x-.6*abs(n0.y+.055));
  col=mix(col,uAlloy>.5 ? vec3(.16,.21,.25) : vec3(.34,.125,.099),corner*.85);
  col*=1.-occ;
  // A tear highlight follows the lower lid, broken into small reflections.
  float tear=1.-smoothstep(.006,.028,abs(n0.y+.37-.045*uLid.x-.28*arc));
  float wet=tear*smoothstep(.42,.95,n0.z)*smoothstep(.31,.77,vessels);
  col+=vec3(.12,.11,.10)*wet;
  if(uCry>0.){
    float pool=smoothstep(.0,.75,uCry)*smoothstep(.52,.91,n0.z);
    float waterline=n0.y+.245-.06*uLid.x-.24*arc;
    float film=1.-smoothstep(.0,.16,abs(waterline));
    col+=vec3(.48,.68,.84)*pool*(.045*film+.28*exp(-1500.*waterline*waterline)*(.3+vessels));
    col+=pool*vec3(.005,.007,.009);
  }
  // A small camera-side fill stays visible when the main lights reflect behind the lids.
  vec3 windowLight=normalize(normalize(uCam-vW)*0.81+L0*0.19);
  vec2 glint=(n0.xy-windowLight.xy)*vec2(.84,1.16);
  float radius=max(.04,.53*length(fwidth(n0.xy)));
  float visible=smoothstep(0.6,0.95,n0.z)*(1.-smoothstep(0.17,0.39,upper));
  vec2 panel=abs(glint)/radius;
  float catchlight=1.-smoothstep(.32,1.21,max(panel.x,panel.y)+.25*min(panel.x,panel.y));
  vec3 sky=mix(vec3(.010,.010,.012),vec3(.025,.031,.04),uAlloy)*exp(-dot(glint,glint)/.048);
  vec3 highlight=(vec3(1.03,1.05,1.07)*mix(.74,1.,uAlloy)*catchlight+sky)*visible*keyTint()*uStudio.z;
  if(uAlloy>.5){
    float spot=length(glint+vec2(.10,-.064));
    highlight+=vec3(1.25,1.39,1.58)*(1.-smoothstep(.031,.067+radius*.36,spot))*visible*uStudio.z;
  }
  reflection=reflection*(1.-occ)+highlight+vec3(.11*wet);
  col+=highlight;
  col=aces(col);
  vec3 lit=inspectLayer(vW.x,fxA(pow(col,vec3(1.0/2.2))),n0,alb,1.-occ,reflection);
  o=vec4(partTint(lit,partEyes),1.);
}`;
