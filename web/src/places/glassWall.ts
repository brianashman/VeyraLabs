/**
 * Glass that looks like glass. What gives a pane away is what it mirrors: little when looked at straight on, much at a
 * slant. So the room is photographed once from each side of the wall, and the shader looks the reflection up in that
 * picture. Nothing is drawn twice while walking about.
 */
import * as THREE from 'three'

type Room = { from: [number, number, number]; low: [number, number, number]; high: [number, number, number] }

const vertex = `
  varying vec3 at, facing, local, extent;
  void main() {
    mat4 place = modelMatrix * instanceMatrix;
    at = (place * vec4(position, 1.0)).xyz;
    facing = normalize(mat3(place) * normal);
    local = position;                                                  // -0.5 to 0.5 across the pane
    extent = vec3(length(place[0]), length(place[1]), length(place[2]));  // the pane in metres
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`

const fragment = `
  uniform samplerCube front, back;   // the room seen from each side of the wall
  uniform vec3 frontFrom, frontLow, frontHigh, backFrom, backLow, backHigh;
  uniform float wall, lit;           // where the wall stands, and how lit the room is (0 to 1)
  varying vec3 at, facing, local, extent;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }

  // Follow the reflected ray to the walls of the room, then ask the picture for that point, seen from where it was taken.
  vec3 mirrored(samplerCube room, vec3 from, vec3 low, vec3 high, vec3 ray, float soft) {
    vec3 far = max((high - at) / ray, (low - at) / ray);
    vec3 hit = at + ray * min(far.x, min(far.y, far.z));
    return textureLod(room, hit - from, soft).rgb;
  }

  void main() {
    vec3 eye = normalize(cameraPosition - at);
    vec3 n = dot(facing, eye) < 0.0 ? -facing : facing;
    vec3 ray = reflect(-eye, n);

    // Greasy marks at hand height and dust near the floor blur the mirror and catch a little light.
    float marks = smoothstep(0.55, 0.85, noise(at.xy * vec2(4.0, 6.0)) * 0.75 + noise(at.xy * 14.0) * 0.25)
                * (0.35 + 0.65 * exp(-pow((at.y - 1.15) * 2.2, 2.0)));
    float dust = smoothstep(0.55, 0.08, at.y) * (0.6 + 0.4 * noise(at.xy * 40.0));
    float soft = 0.8 + marks * 1.2;

    vec3 seen = cameraPosition.z > wall
      ? mirrored(front, frontFrom, frontLow, frontHigh, ray, soft)
      : mirrored(back, backFrom, backLow, backHigh, ray, soft);

    // Fresnel for one face, then both faces of the pane together.
    float one = 0.05 + 0.95 * pow(1.0 - abs(dot(n, eye)), 5.0);
    float shine = 2.0 * one / (1.0 + one);

    // Thick glass shows green along its edges.
    float edge = min((0.5 - abs(local.x)) * max(extent.x, extent.z), (0.5 - abs(local.y)) * extent.y);
    float green = exp(-max(edge, 0.0) * 45.0);

    float body = 0.045 + 0.35 * shine + marks * 0.012 + dust * 0.05 + green * 0.2;
    seen *= 1.0 + 3.0 * smoothstep(0.35, 1.0, max(seen.r, max(seen.g, seen.b)));   // the lamps themselves carry furthest
    vec3 color = seen * shine * 2.0 * lit
               + vec3(0.02, 0.055, 0.05) * body + vec3(0.03, 0.11, 0.09) * green + vec3(0.02, 0.025, 0.03) * (marks * 0.35 + dust);
    gl_FragColor = vec4(color, body);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function glassWall(wall: number, front: Room, back: Room) {
  const rooms = [front, back].map((room) => ({
    ...room,
    picture: new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }),
  }))
  const lit = { value: 1 }
  const vector = (v: [number, number, number]) => ({ value: new THREE.Vector3(...v) })
  const material = new THREE.ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    uniforms: {
      front: { value: rooms[0].picture.texture }, frontFrom: vector(front.from), frontLow: vector(front.low), frontHigh: vector(front.high),
      back: { value: rooms[1].picture.texture }, backFrom: vector(back.from), backLow: vector(back.low), backHigh: vector(back.high),
      wall: { value: wall }, lit,
    },
    vertexShader: vertex,
    fragmentShader: fragment,
  })
  return {
    material,
    lit,
    /** Photographs both sides. Call once, when the lamps and shadows are as they should be. */
    photograph(renderer: THREE.WebGLRenderer, scene: THREE.Scene, panes: THREE.Object3D) {
      panes.visible = false
      const target = renderer.getRenderTarget()
      for (const room of rooms) {
        const camera = new THREE.CubeCamera(0.1, 60, room.picture)
        camera.position.set(...room.from)
        camera.update(renderer, scene)
      }
      renderer.setRenderTarget(target)
      panes.visible = true
    },
    dispose() {
      for (const room of rooms) room.picture.dispose()
      material.dispose()
    },
  }
}
