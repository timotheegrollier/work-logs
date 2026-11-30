import { multiply, normalMatrix3, perspective, rotationX, rotationY, translation, type Mat4 } from './mat4';
import { computeNormals, type Mesh } from './mesh';

/**
 * Rendu WebGL minimal, sans dépendance : maillage triangulaire, ombrage plat,
 * deux faces visibles, caméra orbitale. Pas de textures ni de matériaux — on
 * veut voir la pièce, pas un moteur de jeu. Rendu à la demande (pas de boucle
 * `requestAnimationFrame` continue).
 */

const VERTEX_SHADER = `
attribute vec3 aPos;
attribute vec3 aNormal;
uniform mat4 uMVP;
uniform mat3 uNormalMatrix;
varying vec3 vNormal;
void main() {
  vNormal = uNormalMatrix * aNormal;
  gl_Position = uMVP * vec4(aPos, 1.0);
}`;

const FRAGMENT_SHADER = `
precision mediump float;
varying vec3 vNormal;
void main() {
  vec3 n = normalize(vNormal);
  vec3 light = normalize(vec3(0.4, 0.7, 0.8));
  float shade = 0.35 + 0.65 * abs(dot(n, light));
  vec3 color = vec3(0.72, 0.78, 0.88);
  gl_FragColor = vec4(color * shade, 1.0);
}`;

export const DEFAULT_DISTANCE = 3.2;

export class MeshRenderer {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null;
  private program: WebGLProgram | null = null;
  private positionBuffer: WebGLBuffer | null = null;
  private normalBuffer: WebGLBuffer | null = null;
  private aPos = -1;
  private aNormal = -1;
  private uMVP: WebGLUniformLocation | null = null;
  private uNormalMatrix: WebGLUniformLocation | null = null;
  private triangleCount = 0;
  yaw = 0.6;
  pitch = -0.5;
  distance = DEFAULT_DISTANCE;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2')
      ?? canvas.getContext('webgl')
      ?? (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!this.gl) return;
    this.program = createProgram(this.gl, VERTEX_SHADER, FRAGMENT_SHADER);
    if (!this.program) { this.gl = null; return; }
    this.aPos = this.gl.getAttribLocation(this.program, 'aPos');
    this.aNormal = this.gl.getAttribLocation(this.program, 'aNormal');
    this.uMVP = this.gl.getUniformLocation(this.program, 'uMVP');
    this.uNormalMatrix = this.gl.getUniformLocation(this.program, 'uNormalMatrix');
    this.positionBuffer = this.gl.createBuffer();
    this.normalBuffer = this.gl.createBuffer();
    this.gl.enable(this.gl.DEPTH_TEST);
    this.gl.disable(this.gl.CULL_FACE);
    this.gl.clearColor(0, 0, 0, 0);
  }

  /** WebGL disponible ? Sinon l'appelant affiche un message. */
  get available(): boolean { return this.gl !== null && this.program !== null; }

  setMesh(mesh: Mesh): void {
    const gl = this.gl;
    if (!gl) return;
    const normals = computeNormals(mesh);
    this.triangleCount = Math.floor(mesh.positions.length / 9);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.normalBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, normals, gl.STATIC_DRAW);
  }

  /** Redimensionne le tampon au CSS + densité d'écran. */
  resize(): void {
    const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  render(): void {
    const gl = this.gl;
    if (!gl || !this.program) return;
    this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (this.triangleCount === 0) return;

    const aspect = this.canvas.width / this.canvas.height || 1;
    const projection = perspective(Math.PI / 4, aspect, 0.1, 100);
    const view = translation(0, 0, -this.distance);
    const model: Mat4 = multiply(rotationY(this.yaw), rotationX(this.pitch));
    const mvp = multiply(projection, multiply(view, model));

    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.uMVP, false, mvp);
    gl.uniformMatrix3fv(this.uNormalMatrix, false, normalMatrix3(model));

    gl.bindBuffer(gl.ARRAY_BUFFER, this.positionBuffer);
    gl.enableVertexAttribArray(this.aPos);
    gl.vertexAttribPointer(this.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.normalBuffer);
    gl.enableVertexAttribArray(this.aNormal);
    gl.vertexAttribPointer(this.aNormal, 3, gl.FLOAT, false, 0, 0);

    gl.drawArrays(gl.TRIANGLES, 0, this.triangleCount * 3);
  }

  dispose(): void {
    const gl = this.gl;
    if (!gl) return;
    if (this.positionBuffer) gl.deleteBuffer(this.positionBuffer);
    if (this.normalBuffer) gl.deleteBuffer(this.normalBuffer);
    if (this.program) gl.deleteProgram(this.program);
    this.gl = null;
    this.program = null;
  }
}

function createProgram(gl: WebGLRenderingContext | WebGL2RenderingContext, vertexSource: string, fragmentSource: string): WebGLProgram | null {
  const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
  if (!vertex || !fragment) return null;
  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
  return program;
}

function compileShader(gl: WebGLRenderingContext | WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { gl.deleteShader(shader); return null; }
  return shader;
}
