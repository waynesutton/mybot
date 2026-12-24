#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;    // lens space, one unit across the bezel
layout(location=1) in vec3 aNormal;
uniform mat4 uVP, uModel;
uniform vec3 uEyeAt, uEyeNormal;
uniform vec2 uEye;                  // side, size
out vec3 vObj, vLens, vWorld, vNormal, vFlat, vView;
uniform vec3 uCam;
void main() {
  vec3 mirror=vec3(uEye.x,1.,1.);
  vec3 z=normalize(uEyeNormal*mirror), x=normalize(cross(vec3(0.,1.,0.),z)), y=cross(z,x);
  mat3 basis=mat3(x,y,z);
  mat3 turn=mat3(uModel)*basis;
  vec3 seat=uEyeAt*mirror+z*.017; // proud of the cloth, so the bezel never sinks into it
  vec4 world=uModel*vec4(seat+basis*(aPos*.066*uEye.y),1.);
  vObj=seat+basis*(aPos*.066);
  vLens=aPos;
  vWorld=world.xyz;
  vNormal=turn*aNormal;
  vFlat=turn*normalize(vec3(aPos.xy*.42,1.));
  vView=normalize(uCam-world.xyz)*turn;
  gl_Position=uVP*world;
}
