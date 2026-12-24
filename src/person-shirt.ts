// Unposed chest coordinates in millimetres, with y increasing down the shirt.
// Both meshes use the same pattern. The rounded crew neck keeps its original fit.
export const SHIRT_CUT = /* glsl */ `
uniform vec2 uOutfit; // style, fraction zipped
float zipY(){return mix(304.,110.,uOutfit.y);}
float zipGap(float y){
  float open=max(0.,zipY()-y);
  return open*(.43-.00057*open)*(1.-smoothstep(.92,1.,uOutfit.y));
}
float neckline(vec3 p,float crew){
  if(uOutfit.x<.5)return crew;
  float front=smoothstep(-30.,-10.,p.z);
  float x=abs(p.x);
  if(uOutfit.x<1.5)return mix(crew,max(crew,177.-1.34*x),front);
  // The collar stands higher at the back of the neck.
  if(uOutfit.x<2.5)return max(106.,mix(106.,184.-1.64*x,front));
  // An open zip reveals a crew-neck undershirt.
  return mix(103.,crew,front*smoothstep(.25,3.,zipGap(p.y)-x));
}
// Signed distance inside the folded points, with the seam slanting toward the chest.
float collarFlap(vec2 p){
  float x=abs(p.x), y=p.y-106.;
  return min(min(y,x-47.+.59*y),min(x-6.-.65*y,min(60.+.68*y-x,124.-1.24*y-x)));
}
`;

export const SHIRT_DETAIL = /* glsl */ `
float hem(float dist,float aa){return smoothstep(-aa,aa,dist);}
float trimShirt(vec3 p,float aa,inout vec3 cloth){
  if(uOutfit.x<1.5 || p.z< -30.)return 0.;
  float x=abs(p.x), y=p.y;
  float front=smoothstep(-30.,-10.,p.z);
  vec3 fabric=cloth;
  float metal=0.;
  if(uOutfit.x<2.5){
    float fold=collarFlap(p.xy);
    float edge=max(0.,(184.-y)/1.64);
    float panel=x-edge;
    float stitch=abs(panel-11.);
    fabric*=1.-.2*hem(11.-panel,aa)-.32*hem(.72-stitch,aa);
    // Raised collar, with a dark return and a narrow line of topstitching.
    fabric*=1.-.64*exp(-abs(fold)*.5)*smoothstep(115.,140.,y);
    float flap=hem(fold,aa);
    fabric=mix(fabric,cloth*(1.48-.36*hem(.72-abs(fold-2.6),aa))+.012,flap);
    fabric*=1.-.44*exp(-abs(panel)*.38);
    vec2 b=vec2(p.x,mod(y-179.,39.)-19.5);
    float r=length(b);
    float button=hem(4.9-r,aa)*step(184.,y);
    fabric*=1.-.62*hem(6.-length(b-vec2(.6,1.1)),aa)*step(184.,y);
    float thread=hem(.95-length(vec2(abs(b.x)-1.45,b.y)),aa);
    fabric=mix(fabric,vec3(.072+.12*hem(r-3.35,aa)-.059*thread-.006*b.y),button);
    metal=.48*button;
  }else{
    float gap=zipGap(y), rail=x-gap;
    float lining=hem(-rail,aa);
    float rib=1.-smoothstep(119.,122.,y);
    fabric*=1.+rib*(.08*cos(2.7*p.x)-.28);
    // Keep the undershirt independent of the dyed outer layer.
    float inner=1.-smoothstep(127.,131.,y+.006*x*x);
    fabric=mix(fabric,vec3(.60,.58,.54)*(1.-.23*inner),lining);
    float tape=hem(8.3-abs(rail-2.),aa);
    fabric*=1.-.52*tape;
    fabric*=1.-.31*hem(.68-abs(rail-9.),aa);
    float tooth=.5+.5*cos(1.85*y+step(0.,p.x)*3.14159);
    tooth=mix(tooth,.5,smoothstep(.55,1.5,aa));
    metal=hem(1.42-abs(rail-1.7),aa);
    fabric=mix(fabric,vec3(.13+.26*tooth),metal);
    // The slider and the opening share an anchor. A cutout exposes the teeth beneath.
    vec2 q=vec2(p.x,y-zipY());
    float slider=hem(5.6-length(vec2(q.x,q.y*.78)),aa);
    float pull=hem(min(3.9-abs(q.x-.085*q.y),10.-abs(q.y-11.)),aa);
    pull*=1.-hem(min(1.65-abs(q.x-.085*q.y),4.7-abs(q.y-13.)),aa);
    float tab=max(slider,pull);
    fabric=mix(fabric,vec3(.38+.23*cos(q.x*.84)-.008*q.y),tab);
    metal=max(metal,tab);
  }
  cloth=mix(cloth,fabric,front);
  return metal*front;
}
`;
