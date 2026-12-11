import { useEffect, useRef } from "react";

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG = `
precision highp float;

varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
uniform float uLight;

float causticSource(vec2 q, float t) {
  float arc = length(q - vec2(0.34, -0.36));
  float ring = exp(-pow((arc - 0.78 - 0.025 * sin(t * 0.35)) / 0.072, 2.0));
  float halo = exp(-pow((arc - 0.78) / 0.24, 2.0)) * 0.32;

  float slitDist = abs((q.x * 0.62 + q.y * 0.78) - 0.24 - 0.04 * sin(q.x * 2.2 - t * 0.25));
  float slit = exp(-pow(slitDist / 0.05, 2.0)) * 0.82;
  float slitHalo = exp(-pow(slitDist / 0.17, 2.0)) * 0.24;

  float spot = exp(-pow((q.x - 0.16) / 0.68, 2.0)) * exp(-pow((q.y + 0.04) / 0.54, 2.0));
  return (ring + halo + slit + slitHalo) * spot;
}

vec3 sampleGlassDark(vec2 uv, float aspect, float t, float aaWidth) {
  vec2 q = vec2((uv.x - 0.5) * aspect, uv.y - 0.48);

  vec2 lensOrigin = vec2(0.46, -0.44);
  vec2 toPixel = q - lensOrigin;
  float radius = length(toPixel);
  vec2 radialDir = toPixel / max(radius, 0.0001);

  float angle = atan(toPixel.y, toPixel.x);
  float warpedR = radius + 0.018 * sin(angle * 3.0 + t * 0.22);

  float ringFreq = 18.0;
  float phase = warpedR * ringFreq;
  float f = fract(phase);

  float bevel = max(aaWidth * 1.6, 0.032);
  float smoothSeam = smoothstep(0.0, bevel, f) * smoothstep(1.0, 1.0 - bevel, f);
  float centered = (f * 2.0 - 1.0) * smoothSeam;

  float lensProfile = centered * (1.0 - 0.34 * centered * centered);
  vec2 refractVec = radialDir * (lensProfile / ringFreq) * 2.1;

  vec2 dispStep = radialDir * (0.62 / ringFreq);
  float s0 = causticSource(q + refractVec + dispStep * 1.45, t);
  float s1 = causticSource(q + refractVec + dispStep * 0.72, t);
  float s2 = causticSource(q + refractVec,                   t);
  float s3 = causticSource(q + refractVec - dispStep * 0.72, t);
  float s4 = causticSource(q + refractVec - dispStep * 1.45, t);

  vec3 col = vec3(0.0);
  col += vec3(0.96, 0.30, 0.08) * s0 * 0.34;
  col += vec3(1.00, 0.68, 0.24) * s1 * 0.36;
  col += vec3(0.88, 0.94, 1.00) * s2 * 0.34;
  col += vec3(0.24, 0.72, 1.00) * s3 * 0.42;
  col += vec3(0.16, 0.30, 0.96) * s4 * 0.46;

  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float rimBright = exp(-pow((f - bevel * 0.85) / 0.075, 2.0)) * smoothstep(0.0, bevel * 0.85, f);
  float rimSoft = exp(-pow((1.0 - bevel * 0.85 - f) / 0.065, 2.0)) * smoothstep(1.0, 1.0 - bevel * 0.85, f);

  vec3 rimTint = mix(vec3(0.62, 0.84, 1.00), vec3(1.00, 0.86, 0.64), clamp(col.r / (col.b + 0.25), 0.0, 1.0));
  col += rimTint * rimBright * (0.012 + 0.28 * pow(clamp(lum, 0.0, 1.0), 0.8));
  col += vec3(0.55, 0.74, 1.00) * rimSoft * (0.006 + 0.08 * clamp(lum, 0.0, 1.0));

  float studioSheen = exp(-pow(radius - 0.74, 2.0) * 1.6) * rimBright * 0.042;
  col += vec3(0.65, 0.78, 0.96) * studioSheen;

  return col;
}

vec3 sampleGlassLight(vec2 uv, float aspect, float t, float aaWidth) {
  vec2 q = vec2((uv.x - 0.5) * aspect, uv.y - 0.48);

  vec2 lensOrigin = vec2(0.46, -0.44);
  vec2 toPixel = q - lensOrigin;
  float radius = length(toPixel);
  vec2 radialDir = toPixel / max(radius, 0.0001);

  float angle = atan(toPixel.y, toPixel.x);
  float warpedR = radius + 0.018 * sin(angle * 3.0 + t * 0.22);

  float ringFreq = 18.0;
  float phase = warpedR * ringFreq;
  float f = fract(phase);

  float bevel = max(aaWidth * 1.6, 0.032);
  float smoothSeam = smoothstep(0.0, bevel, f) * smoothstep(1.0, 1.0 - bevel, f);
  float centered = (f * 2.0 - 1.0) * smoothSeam;

  float lensProfile = centered * (1.0 - 0.34 * centered * centered);
  vec2 refractVec = radialDir * (lensProfile / ringFreq) * 2.1;

  vec2 dispStep = radialDir * (0.62 / ringFreq);
  float s0 = causticSource(q + refractVec + dispStep * 1.45, t);
  float s1 = causticSource(q + refractVec + dispStep * 0.72, t);
  float s2 = causticSource(q + refractVec,                   t);
  float s3 = causticSource(q + refractVec - dispStep * 0.72, t);
  float s4 = causticSource(q + refractVec - dispStep * 1.45, t);

  vec3 lightBg = vec3(244.0 / 255.0, 244.0 / 255.0, 245.0 / 255.0);

  vec3 absorb = vec3(0.0);
  absorb += vec3(0.06, 0.34, 0.62) * s0 * 0.24;
  absorb += vec3(0.04, 0.20, 0.48) * s1 * 0.22;
  absorb += vec3(0.14, 0.14, 0.16) * s2 * 0.12;
  absorb += vec3(0.46, 0.24, 0.06) * s3 * 0.28;
  absorb += vec3(0.56, 0.36, 0.08) * s4 * 0.30;

  float field = clamp((s0 + s1 + s2 + s3 + s4) * 0.28, 0.0, 1.0);
  float envelope = exp(-pow(radius - 0.72, 2.0) * 1.35);

  float grooveShade = max(-centered, 0.0) * (0.042 * envelope + 0.065 * field);
  float rimBright = exp(-pow((f - bevel * 0.85) / 0.08, 2.0)) * smoothstep(0.0, bevel * 0.85, f);
  float rimSoft = exp(-pow((1.0 - bevel * 0.85 - f) / 0.07, 2.0)) * smoothstep(1.0, 1.0 - bevel * 0.85, f);

  vec3 col = lightBg * exp(-absorb);
  col -= vec3(0.72, 0.76, 0.86) * grooveShade;
  col = mix(col, vec3(1.0), clamp(rimBright * (0.34 * envelope + 0.46 * field), 0.0, 0.75));
  col -= vec3(0.10, 0.12, 0.16) * rimSoft * (0.14 * envelope + 0.18 * field);

  return col;
}

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float t = uTime;
  vec2 px = 1.0 / max(uResolution, vec2(1.0));
  float aaWidth = (18.0 * 1.5) / max(uResolution.y, 1.0);

  float bottomFade = smoothstep(0.98, 0.62, uv.y);
  float topCalm = smoothstep(0.04, 0.42, length((uv - vec2(0.24, 0.22)) * vec2(1.1, 1.3)));
  float mask = bottomFade * mix(0.38, 1.0, topCalm);

  vec3 finalCol;

  if (uLight < 0.5) {
    vec3 col = (
      sampleGlassDark(uv + px * vec2( 0.375,  0.125), aspect, t, aaWidth) +
      sampleGlassDark(uv + px * vec2(-0.125,  0.375), aspect, t, aaWidth) +
      sampleGlassDark(uv + px * vec2(-0.375, -0.125), aspect, t, aaWidth) +
      sampleGlassDark(uv + px * vec2( 0.125, -0.375), aspect, t, aaWidth)
    ) * 0.25;

    col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
    vec3 bg = vec3(10.0 / 255.0);
    finalCol = bg + col * mask;
  } else {
    vec3 col = (
      sampleGlassLight(uv + px * vec2( 0.375,  0.125), aspect, t, aaWidth) +
      sampleGlassLight(uv + px * vec2(-0.125,  0.375), aspect, t, aaWidth) +
      sampleGlassLight(uv + px * vec2(-0.375, -0.125), aspect, t, aaWidth) +
      sampleGlassLight(uv + px * vec2( 0.125, -0.375), aspect, t, aaWidth)
    ) * 0.25;

    vec3 lightBg = vec3(244.0 / 255.0, 244.0 / 255.0, 245.0 / 255.0);
    finalCol = mix(lightBg, col, mask);
  }

  float n1 = ign(gl_FragCoord.xy);
  float n2 = ign(gl_FragCoord.xy + vec2(47.0, 17.0));
  float triDither = (n1 - n2);
  finalCol += triDither * (2.4 / 255.0);

  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);

  if (!shader) return null;

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }

  return shader;
}

function isLightMode(): boolean {
  if (typeof document === "undefined") return false;

  return !document.documentElement.classList.contains("dark");
}

export function GlassDispersionCanvas({ reducedMotion }: { reducedMotion: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });

    if (!gl) return;

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERT);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAG);

    if (!vert || !frag) {
      if (vert) gl.deleteShader(vert);

      if (frag) gl.deleteShader(frag);

      return;
    }

    const program = gl.createProgram();

    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      return;
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const posLoc = gl.getAttribLocation(program, "aPos");
    const timeLoc = gl.getUniformLocation(program, "uTime");
    const resLoc = gl.getUniformLocation(program, "uResolution");
    const lightLoc = gl.getUniformLocation(program, "uLight");

    gl.useProgram(program);
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    let width = 0;
    let height = 0;
    let lightValue = isLightMode() ? 1 : 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.max(1, Math.round(rect.width * dpr));
      const nextH = Math.max(1, Math.round(rect.height * dpr));

      if (nextW === width && nextH === height) return;

      width = nextW;
      height = nextH;
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    };

    const start = performance.now();
    let raf = 0;

    const renderFrame = (now: number) => {
      gl.uniform1f(timeLoc, reducedMotion ? 0 : (now - start) * 0.001);
      gl.uniform2f(resLoc, width, height);
      gl.uniform1f(lightLoc, lightValue);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            resize();
            renderFrame(reducedMotion ? 0 : performance.now());
          });

    const themeObserver =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(() => {
            const nextLight = isLightMode() ? 1 : 0;

            if (nextLight === lightValue) return;

            lightValue = nextLight;
            renderFrame(performance.now());
          });

    resizeObserver?.observe(canvas);
    themeObserver?.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    resize();

    const loop = (now: number) => {
      if (!document.hidden) renderFrame(now);

      raf = requestAnimationFrame(loop);
    };

    renderFrame(start);

    if (!reducedMotion) {
      raf = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(raf);
      resizeObserver?.disconnect();
      themeObserver?.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      gl.deleteProgram(program);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} className="auth-glass-canvas" aria-hidden="true" />;
}
