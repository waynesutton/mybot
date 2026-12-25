/** Air in the cheeks, shared by the skin and every kind of loose hair. */
export const CHEEK_AIR = /* glsl */ `
uniform vec3 uAir;   // height of the mouth, then the air on the +x and -x side
// Skin and hair at the same angle around the head move out by the same
// distance, so a full cheek pushes hair aside and never comes through it.
const vec3 CHEEK=vec3(.90,.026,.0135);   // angle from the front, depth of the axis, travel
vec2 cheekAt(vec3 rest){ return vec2(atan(abs(rest.x),rest.z-CHEEK.y)-CHEEK.x,rest.y-uAir.x-.004); }
float cheekSide(vec3 rest){ return mix(uAir.z,uAir.y,smoothstep(-.008,.008,rest.x)); }
vec3 cheekOut(vec3 rest){ return vec3(rest.x,0.,rest.z-CHEEK.y)/max(length(rest.xz-vec2(0.,CHEEK.y)),.012); }
float cheekSpan(vec2 at){ float a=at.x/.56, y=at.y/(at.y>0.?.027:.023); return exp(-a*a-y*y); }
// Hair that hangs past the cheek rests on it, so its ends stay out too.
vec3 hairAir(vec3 rest){
  float air=cheekSide(rest);
  if(air<=0.) return vec3(0.);
  vec2 at=cheekAt(rest);
  // Layers further from the skin take up the push and keep the outline of the cut.
  float loose=1.-.72*smoothstep(0.,.034,length(rest.xz-vec2(0.,CHEEK.y))-.060-.7*max(0.,at.y));
  if(at.y<0.) at.y*=.34;
  return cheekOut(rest)*CHEEK.z*air*cheekSpan(at)*loose;
}
`;
