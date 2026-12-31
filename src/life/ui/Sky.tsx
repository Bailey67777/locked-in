"use client";

import { useEffect, useRef } from "react";

/** A sky with clouds going past, drawn live, and turned green at the end because he asked for it. The deep part of it, so white words and white pages both read against it. */
const FRAG = `precision highp float;uniform vec2 R;uniform float T;
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<6;i++){s+=a*ns(p);p=m*p;a*=.5;}return s;}
void main(){vec2 u=gl_FragCoord.xy/R;float asp=R.x/(R.y*2.3);u.y=mix(.3565,.7913,u.y);
vec3 c=mix(vec3(.839,.918,.988),vec3(.361,.643,.933),smoothstep(0.,.42,u.y));c=mix(c,vec3(.102,.376,.808),smoothstep(.3,1.,u.y));
vec2 sp=vec2(.66,.86);float ds=length((u-sp)*vec2(max(asp,.76),1.));vec3 warm=vec3(1.,.97,.9);c+=warm*(.55*exp(-ds*3.2)+.45*exp(-ds*9.));
vec3 rd=normalize(vec3((u.x-.5)*asp*1.15,u.y*.62+.075,1.));vec2 p=rd.xz/rd.y*.62+vec2(T*.012,0.);
float w=fb(p*.7+3.),d=fb(p*1.35+w*1.1),cv=smoothstep(.47,.78,d);vec2 ld=normalize(sp-u+.001)*vec2(1.,-1.);
float s=clamp(.55+(d-fb(p*1.35+w*1.1+ld*.16))*4.2,0.,1.);
c=mix(c,mix(vec3(.588,.69,.824),vec3(1.),s)+warm*.38*exp(-ds*3.4),cv*smoothstep(0.,.16,u.y)*.93);
c=clamp(c,0.,1.);c=clamp(mix(vec3(dot(c,vec3(.213,.715,.072))),c,1.5),0.,1.)*.74;float gr=c.b*.86;c=vec3(c.r*.8,gr,max(gr*.42,c.r*.8));gl_FragColor=vec4(c+(h2(gl_FragCoord.xy+T)-.5)/160.,1.);}`;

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
    // Clouds are soft: one dot for each point is plenty, and thirty times a second.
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
