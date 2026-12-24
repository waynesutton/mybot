#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aRow;
uniform mat4 uVP, uBody;
uniform vec3 uTurn, uShift, uPivot; // head yaw, pitch, roll; lift, lean; joint
uniform float uBreath;
out vec3 vPos, vRest, vWorld, vNormal;
out float vRow;
mat3 rX(float a) { float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
mat3 rY(float a) { float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rZ(float a) { float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
void main() {
  vec3 p=aPos;
  p.y=-.4+(p.y+.4)*(1.+uBreath*.012);
  // The collar moves with the head and eases into the still shoulders.
  float w=smoothstep(-1.02,-.56,aRow);
  w=w*w*(3.-2.*w);
  mat3 turn=rY(uTurn.x*w)*rX(-uTurn.y*w)*rZ(uTurn.z*w);
  p=uShift*w+uPivot+turn*(p-uPivot);
  vec4 world=uBody*vec4(p,1.);
  vPos=aPos; vRest=aNormal; vRow=aRow;
  vWorld=world.xyz;
  vNormal=mat3(uBody)*(turn*aNormal);
  gl_Position=uVP*world;
}
