// Shared by the head, eyes and suit. Colours are linear until finish().
uniform vec3 uCam;
uniform vec3 uShell, uFront, uSuit, uGlow;
uniform vec4 uTint, uLevel; // state tint; ring level, voice, dim, mask
uniform float uGlass;

float sq(float x) { return x*x; }
float cover(float d, float aa) { return 1.-smoothstep(-aa,aa,d); }
float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }

float stitch(vec2 q) {
  float row=floor(q.y);
  vec2 f=vec2(fract(q.x+.5*mod(row,2.)),fract(q.y))-.5;
  return exp(-dot(f*f,vec2(9.,6.)));
}
// Raised stitches lit from the upper left. Settle on the average before they turn to moire.
float weave(vec2 p, float pitch) {
  vec2 q=p/pitch, w=fwidth(q);
  float keep=1.-smoothstep(.28,.72,max(w.x,w.y));
  if(keep<=0.) return 1.;
  float relief=stitch(q)-stitch(q+vec2(.24,-.26));
  float gap=stitch(q)-.42;
  return 1.+keep*(.30*relief+.22*gap+.05*(hash(floor(q))-.5));
}
// Project the knit from the three axes so it never bunches up at the crown.
float knit(vec3 p, vec3 n, float pitch) {
  vec3 w=pow(abs(n),vec3(6.));
  w/=w.x+w.y+w.z;
  return weave(p.xy,pitch)*w.z+weave(p.zy,pitch)*w.x+weave(p.xz,pitch)*w.y;
}
// Wrapped studio light with a pale fuzz along the outline, like brushed wool.
vec3 cloth(vec3 albedo, vec3 n, vec3 v, float ao) {
  float key=clamp((dot(n,normalize(vec3(-.52,.72,.62)))+.32)/1.32,0.,1.);
  float fill=max(0.,dot(n,normalize(vec3(.86,.12,.42))));
  float back=max(0.,dot(n,normalize(vec3(.55,.35,-.8))));
  vec3 light=mix(vec3(.17,.17,.18),vec3(.36,.37,.39),.5+.5*n.y);
  light+=vec3(1.02,.985,.93)*key*key+vec3(.13,.14,.16)*fill+.16*back;
  float edge=pow(1.-clamp(dot(n,v),0.,1.),3.2);
  return albedo*light*ao+(albedo*.55+.02)*edge*(.25+.75*key)*ao;
}
// What a polished surface sees: a tall softbox on the left, one overhead and a dim strip on the right.
float studio(vec3 r) {
  float left=cover(abs(r.x+.66)-.13,.10)*cover(abs(r.y-.12)-.56,.16)*smoothstep(-.35,.1,r.z);
  float top=cover(length(vec2(r.x+.1,r.z-.2)*vec2(.8,1.))-.42,.16)*smoothstep(.55,.85,r.y);
  float right=cover(abs(r.x-.9)-.035,.05)*cover(abs(r.y-.05)-.6,.2);
  return .035+.10*smoothstep(-.3,1.,r.y)+left+1.1*top+.45*right;
}
vec3 gloss(vec3 n, vec3 v) {
  float f=.045+.8*pow(1.-clamp(dot(n,v),0.,1.),4.);
  return vec3(.0045,.0048,.0056)+vec3(.94,.97,1.)*studio(reflect(-v,n))*f;
}
vec3 ringLight() { return mix(uGlow,uTint.rgb,clamp(uTint.a*1.9,0.,.92)); }
vec3 finish(vec3 c) {
  c*=uLevel.z;
  c=c/(1.+.18*c);
  return pow(max(c,0.),vec3(1./2.2));
}
