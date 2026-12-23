import * as THREE from 'three'

/** Cielo diurno para reflejos y luz ambiente: horizonte claro, cenit azul, suelo vegetal y halo del sol en la misma direccion que la luz principal. */
export function skylight(r: THREE.WebGLRenderer) {
  const scene = new THREE.Scene(), gen = new THREE.PMREMGenerator(r), geo = new THREE.SphereGeometry(10, 48, 24)
  const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize(d); float y = n.y; vec3 sky = mix(vec3(.98, .97, .94), vec3(.46, .60, .80), pow(clamp(y, 0., 1.), .55)), land = mix(vec3(.50, .47, .38), vec3(.30, .29, .21), clamp(-y * 2.5, 0., 1.));
      float s = max(dot(n, normalize(vec3(-.746, 1.12, .503))), 0.); vec3 c = mix(land, sky, smoothstep(-.03, .05, y)); c += vec3(1., .93, .78) * (pow(s, 6.) * .35 + pow(s, 90.) * 2.5); gl_FragColor = vec4(c, 1.); }` })
  scene.add(new THREE.Mesh(geo, mat)); const t = gen.fromScene(scene, .015).texture; geo.dispose(); mat.dispose(); gen.dispose(); return t
}
