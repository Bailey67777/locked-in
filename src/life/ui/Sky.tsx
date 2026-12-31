"use client";

import { useEffect, useRef } from "react";

/** Green marble, drawn live: ink folded through ink, slowly moving. Never so pale that white words on it, or the words cut out of the white page, are hard to read. */
const FRAG = `precision highp float;uniform vec2 R;uniform float T;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<4;i++){s+=a*ns(p);p=m*p;a*=.5;}return s;}
void main(){vec2 p=gl_FragCoord.xy/min(R.x,R.y*.62)*2.3;float t=T*.03;
vec2 a=vec2(fb(p+vec2(t,0.)),fb(p+vec2(5.2,1.3-t))),b=vec2(fb(p+2.6*a+vec2(1.7,9.2+t)),fb(p+2.6*a+vec2(8.3-t,2.8)));float m=smoothstep(.27,.68,fb(p+2.4*b));
vec3 c=mix(vec3(.015,.36,.165),vec3(.05,.62,.28),smoothstep(0.,.5,m));c=mix(c,vec3(.4,.82,.48),smoothstep(.5,1.,m)*.85);c=mix(c,vec3(.01,.43,.24),smoothstep(.45,.8,length(b))*.4);
gl_FragColor=vec4(c+(h2(gl_FragCoord.xy+T)-.5)/160.,1.);}`;

/** Without WebGL nothing is drawn, and the plain green behind it shows instead. */
export function Sky() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, g = cv?.getContext("webgl", { antialias: false, alpha: true, powerPreference: "low-power" });
    if (!cv || !g) return;
    const add = (p: WebGLProgram, type: number, src: string) => { const s = g.createShader(type); if (s) { g.shaderSource(s, src); g.compileShader(s); g.attachShader(p, s); } };
    const p = g.createProgram();
    if (!p) return;
    add(p, g.VERTEX_SHADER, "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}");
    add(p, g.FRAGMENT_SHADER, FRAG);
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) return;
    g.useProgram(p);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    const a = g.getAttribLocation(p, "a"), R = g.getUniformLocation(p, "R"), T = g.getUniformLocation(p, "T");
    g.enableVertexAttribArray(a);
    g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
    const still = matchMedia("(prefers-reduced-motion:reduce)").matches, from = performance.now();
    let raf = 0, last = -99;
    const draw = (t: number) => { g.uniform2f(R, cv.width, cv.height); g.uniform1f(T, 47 + (still ? 0 : t - from) / 1000); g.drawArrays(g.TRIANGLES, 0, 3); };
    // It is soft: one dot for each point is plenty, and thirty times a second.
    const size = () => { cv.width = cv.clientWidth; cv.height = cv.clientHeight; g.viewport(0, 0, cv.width, cv.height); draw(performance.now()); };
    const go = (t: number) => { raf = requestAnimationFrame(go); if (t - last < 32) return; last = t; draw(t); };
    size();
    const watch = new ResizeObserver(size);
    watch.observe(cv);
    if (!still) raf = requestAnimationFrame(go);
    return () => { cancelAnimationFrame(raf); watch.disconnect(); g.getExtension("WEBGL_lose_context")?.loseContext(); };
  }, []);
  return <canvas ref={ref} className="sky2" aria-hidden />;
}
