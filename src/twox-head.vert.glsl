#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
uniform mat4 uVP, uModel;
out vec3 vObj, vRest, vWorld, vNormal, vEgg;
void main() {
  vec4 world=uModel*vec4(aPos,1.);
  vObj=aPos; vRest=aNormal;
  vWorld=world.xyz;
  vNormal=mat3(uModel)*aNormal;
  // Polished glass spans the eye hollows, so it reflects from a plain egg.
  vEgg=mat3(uModel)*normalize(vec3(aPos.x/.164,(aPos.y+.05)/.38,(aPos.z-.04)/.257));
  gl_Position=uVP*world;
}
