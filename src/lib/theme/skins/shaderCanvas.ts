// =====================================================================
//  shaderCanvas.ts — lets a canvas be painted by the graphics card
// =====================================================================
//
// A "fragment shader" is a small program (in a language called GLSL) that the
// graphics card runs once for EVERY pixel. It answers one question: "what
// color is this pixel?" Graphics cards do that for millions of pixels at the
// same time, so it's perfect for liquid chrome (y2k/) and landscapes (aero/).
//
// Every shader here gets two inputs:
//     uniform vec2 size;    the picture's width and height in pixels
//     uniform float time;   seconds, for movement
//
// Usage:
//     const draw = shaderCanvas(canvas, SHADER);
//     draw?.(seconds);      // the ?. skips it if the computer can't do it

const TRIANGLE = `#version 300 es
// One giant triangle that covers the whole picture, so every pixel gets asked.
void main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1), 0.0, 1.0); }`;

/** Gets a canvas ready. Returns its draw function, or null if this computer can't do it. */
export function shaderCanvas(canvas: HTMLCanvasElement, shaderCode: string): ((seconds: number) => void) | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram()!;
  for (const [kind, code] of [[gl.VERTEX_SHADER, TRIANGLE], [gl.FRAGMENT_SHADER, shaderCode]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    const problem = gl.getShaderInfoLog(shader);
    if (problem?.trim()) console.warn("Shader:", problem);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const size = gl.getUniformLocation(program, "size");
  const time = gl.getUniformLocation(program, "time");
  return (seconds) => {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    gl.uniform1f(time, seconds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
