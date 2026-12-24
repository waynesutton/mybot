// The skin of the People lips: border, colour, creases and pads. Distances are
// millimeters from the closed seam of the unsculpted head, so everything here
// travels with the lip through sculpting, speech and smiles.
export const LIP_GLSL = /* glsl */ `
uniform vec3 uLips;      // lines, 0..1; edge and tone, -1..1
uniform vec4 uLipLook;   // two-tone, 0..1; warmth and plumpness, -1..1; border light, 0..1
uniform vec4 uLipUpper;  // a chosen bare shade; w is 0 to follow the skin
uniform vec3 uLipLower;
uniform vec4 uLipForm;   // side fullness, -1..1; philtrum and liner, 0..1; lipstick finish
bool finish(float id){ return uLip.a>0. && abs(uLipForm.w-id)<.5; }   // 1 matte, 2 metallic, 3 vinyl, 4 ombre

// The raised border of the scanned lips. The coloured part of a real lip runs
// right up to this ridge and stays full most of the way to the corners.
float lipTop(float side,float parted){
  float u=clamp(side/24.6,0.,1.);
  float rise=9.25*(1.-.97*pow(u,2.55*exp2(.62*uLipForm.x)));
  rise-=(1.95-.25*parted)*exp(-.066*side*side);
  // A smile stretches the upper lip thin, but its colour still meets the corner.
  return rise+parted*(.35+.9*exp(-pow((u-.80)*4.6,2.))-.5*(1.-u));
}
float lipBottom(float side){
  float u=clamp(side/24.6,0.,1.);
  return 11.9*(1.-.97*pow(u,2.5*exp2(.62*uLipForm.x)));
}

// One family of creases. Each has its own place, length, width and depth, and
// wanders a little on the way to the border. Sines keep it cheap in close-ups.
float creases(vec2 q,float gap,float seed,float along){
  float c=q.x/gap, cell=floor(c), sum=0.;
  for(float i=-1.;i<=1.;i++){
    float id=cell+i;
    float a=h3(vec3(id,seed,1.)), b=h3(vec3(id,seed,5.)), w=h3(vec3(id,seed,9.));
    float bend=.055*sin(q.y*(.50+.5*w)+a*37.)+.04*sin(q.y*1.31+b*23.)+(a-.5)*.05*q.y;
    float d=(c-id-.5-.70*(a-.5)-bend)*gap;
    float wide=gap*mix(.09,.21,w);
    float reach=smoothstep(.34*b-.12,.34*b+.10,along)*(1.-smoothstep(.62+.46*a,.80+.46*a,along));
    sum=max(sum,(.18+.82*b*b)*reach*exp(-d*d/(wide*wide)));
  }
  return sum;
}
// Height in millimeters. x: relief, y: how deep in a crease, for colour.
vec2 lipSkin(vec2 p,float along,float lower,float px,float lines){
  // Creases fan out from the seam towards the border.
  vec2 q=vec2(p.x/(1.+.020*abs(p.y)),p.y);
  float near=1.-smoothstep(.10,.42,px), fine=1.-smoothstep(.05,.20,px);
  float main=creases(q,1.45,mix(3.,8.,lower),along)*near;
  // Skip the finest creases once they are smaller than a pixel.
  float thin=fine>0. ? creases(q+vec2(.4,0.),.62,mix(14.,19.,lower),along)*fine : 0.;
  float hair=px<.10 ? creases(q+vec2(.1,0.),.27,mix(25.,29.,lower),along)*(1.-smoothstep(.03,.10,px)) : 0.;
  // Between the creases the skin swells into soft cushions. The upper lip is
  // also crossed by small horizontal folds near its border.
  float swell=vn(vec3(q*vec2(1.25,.30),2.+lower))+.5*vn(vec3(q*vec2(2.9,.55),6.+lower));
  float cross_=abs(vn(vec3(q*vec2(1.5,2.9),31.))-.5)*2.;
  float grain=vn(vec3(q*vec2(4.6,3.4),7.));
  float crossed=mix(smoothstep(.20,.75,along),.45*smoothstep(.50,1.,along),lower);
  float groove=max(main,max(.55*thin,.25*hair));
  float height=-lines*(.215*main+.092*thin+.030*hair)+(.05+.15*lines)*(swell-.75)*near
    +fine*((.012+.060*lines)*crossed*min(cross_*2.2,1.)+(.010+.022*lines)*(grain-.5));
  return vec2(height,groove);
}
// The broad shape under the skin: two cushions on the lower lip with a shallow
// cleft between them, and a tubercle in the middle of the upper lip.
float lipPads(vec2 p,float lower){
  float x=abs(p.x), full=.95+.85*uLipLook.z;
  float below=1.25*exp(-pow((x-6.3)/5.0,2.)-pow((p.y+5.3)/3.7,2.))-.34*exp(-pow(x/1.05,2.)-pow((p.y+4.4)/3.6,2.));
  float above=.95*exp(-pow(x/3.1,2.)-pow((p.y-2.7)/2.5,2.))+.62*exp(-pow((x-9.4)/5.0,2.)-pow((p.y-4.1)/2.8,2.));
  return full*mix(above,below,lower);
}
// Bare lips. Real ones are rarely a single colour: the upper lip and the rim
// carry more brown pigment, and the lower lip shows more blood.
vec3 lipBare(vec3 base,float darkS,float along,float lower,float u){
  // Even a pink lip gets darker with the skin around it.
  float shadeOf=mix(.50,1.,smoothstep(.015,.17,dot(base,vec3(.2126,.7152,.0722))));
  vec3 rosy=mix(base*vec3(.80,.375,.45),mix(base*vec3(1.25,.72,.86),vec3(.27,.112,.098)*shadeOf,.58),darkS);
  vec3 brown=base*mix(vec3(.70,.43,.47),vec3(.86,.72,.84),darkS);
  vec3 blood=mix(base*vec3(.74,.25,.27),vec3(.32,.060,.052),.35+.45*darkS);
  float amount=clamp(uLipLook.x*1.5,0.,1.), extra=max(0.,uLipLook.x-.66)*3.;
  float upperPig=mix(smoothstep(.02,.62,along),1.,.25*extra);
  float rimPig=max(smoothstep(mix(.50,.38,darkS),1.02,along),smoothstep(mix(.45,.30,darkS),.98,u));
  float pig=mix(upperPig*mix(.78,1.,darkS),rimPig*mix(.55,.92,darkS),lower)*amount;
  // Two-tone lips are also pinker below.
  rosy=mix(rosy,mix(base*vec3(1.02,.50,.56),vec3(.36,.165,.145)*shadeOf,.60*darkS+.08),lower*amount*(1.-smoothstep(.62,1.,along)));
  vec3 c=mix(rosy,brown,pig);
  c=mix(c,blood,(1.-smoothstep(.0,.36,along))*mix(.72,.50,lower)*(1.-.35*darkS));
  if(uLipUpper.w>.5){
    // The key light and exposure brighten and saturate a pale lower lip more
    // than a dark upper one. Undo that so the lips match their swatch.
    float apart=smoothstep(0.,.40,uLipLook.x), seenUp=dot(uLipUpper.rgb,vec3(.2126,.7152,.0722)), seenLow=dot(uLipLower,vec3(.2126,.7152,.0722));
    vec3 up=seenUp*pow(uLipUpper.rgb/seenUp,vec3(.98))*mix(1.15,.95,darkS);
    vec3 low=seenLow*pow(uLipLower/seenLow,vec3(.86))*mix(.80,.43,darkS);
    vec3 mid=.5*(up+low);
    up=mix(mid,up,apart)*(1.-.20*extra);
    low=mix(mid,low,apart)*(1.+.10*extra);
    // The pink sits in the middle of the lower lip. Its rim and corners go
    // back to the shade of the upper lip, then to the skin.
    float rim=max(smoothstep(.36,1.0,along),smoothstep(.22,.90,u));
    vec3 lowerC=mix(low,mix(up,base,.40),.88*rim);
    vec3 upperC=mix(up,base,.30*smoothstep(.55,1.05,along));
    c=mix(upperC,lowerC,lower);
    c=mix(c,low*vec3(.92,.58,.58),(1.-smoothstep(.0,.30,along))*mix(.42,.34,lower));
  }
  // Deep lips darken from the border and keep some pink inside.
  float outer=smoothstep(.10,.62,along);
  c*=uLips.z>0. ? mix(vec3(1.),mix(vec3(.94,.82,.85),mix(vec3(.60,.60,.65),vec3(.50,.56,.62),darkS),outer),uLips.z)
    : mix(vec3(1.),vec3(1.22,1.13,1.17),-uLips.z);
  float w=uLipLook.y;
  return c*(w>0. ? mix(vec3(1.),vec3(1.07,1.02,.70),w) : mix(vec3(1.),vec3(.95,.80,1.32),-w));
}
`;
