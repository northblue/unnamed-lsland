// Linear RGB. p spans the visible sky, independent of scene size and pixel density.
export const auroraGLSL = /* glsl */ `
float filament(float x) {
  float i=floor(x), f=fract(x);
  return mix(fract(sin(i*19.343)*3521.7),fract(sin((i+1.)*19.343)*3521.7),f*f*(3.-2.*f));
}
vec3 curtain(vec2 p, float t, float phase) {
  float x = p.x + phase + .075*p.y + .025*sin(4.*p.y+t);
  float fold = .37*sin(5.1*x+t)+.19*sin(9.*x-t*.6)+.055*cos(17.*x+.9*t);
  float height = p.y - .16 - fold*.51 - .16*phase;
  float u = x+.08*sin(5.*x+t*.32)+.02*t;
  float ray = .32+.32*filament(u*45.)+.32*filament(u*162.)+.17*filament(u*440.);
  float envelope = smoothstep(-.12,.045,height)*exp(-max(height,0.)*3.9);
  float beam = envelope*ray*(.18+.9*filament(6.*u));
  vec3 hue = mix(vec3(.022,1.,.52),vec3(.035,.56,1.),.5+.46*sin(8.*x+t*.9));
  hue=mix(hue,vec3(.56,.13,1.),smoothstep(.04,.55,height));
  return hue*beam+vec3(.04,.32,.19)*exp(-abs(height)*13.)*ray;
}
vec3 aurora(vec2 uv, float aspect, float seconds) {
  vec2 p=vec2((uv.x-.5)*clamp(aspect,.95,2.2), (uv.y-.63)*2.75);
  float t=seconds*.18;
  return (curtain(p,t,0.)+curtain(p,t*.8,1.75)*.65)*smoothstep(.55,.71,uv.y);
}
`;
