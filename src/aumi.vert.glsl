#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec2 aJoint;
uniform mat4 uVP, uHead, uBody;
uniform vec3 uSocket;
uniform vec4 uMotion;
out vec3 vPos, vNormal, vWorld;
flat out int part;

void main() {
  part=int(aJoint.x);
  vec3 p=aPos;
  vPos=p;
  if(part==1) {
    // The optical barrel floats inside the fixed bezel. Only the flexible diffuser stretches.
    float r=length(vec2(abs(p.x),p.y)-uSocket.xy)/uSocket.z;
    p.xy+=uSocket.z*.215*uMotion.xy*(1.-smoothstep(.51,.94,r));
  }
  mat4 m=uBody*(1.-aJoint.y)+uHead*aJoint.y;
  p.y+=.014*uMotion.z*(1.-aJoint.y);
  vec4 world=m*vec4(p,1.);
  vWorld=world.xyz;
  vNormal=mat3(m)*aNormal;
  gl_Position=uVP*world;
}
