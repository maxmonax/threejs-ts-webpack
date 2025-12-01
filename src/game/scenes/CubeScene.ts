import * as THREE from "three";
import { Params } from "../data/Params";
import { SceneNames } from "./SceneNames";
import { Config } from "../data/Config";
import { BasicScene } from "@/core/scene/BasicScene";
import { SIMPLEX } from "../vfx/simplex";
import { ThreeLoader } from "@/utils/threejs/ThreeLoader";
import { TextureAlias } from "../data/TextureData";

// v1
const uniforms1 = {
  uTime: { value: 0 },
};
const toonWaterVShader = `
// vertex.glsl
varying vec2 vUv;
varying float vWave;

uniform float uTime;

void main() {
    vUv = uv;
    
    // создаём псевдо-волны с разной амплитудой и частотой
    float wave1 = sin(position.x * 2.0 + uTime * 1.5) * 0.05;
    float wave2 = sin(position.y * 3.0 + uTime * 1.2) * 0.03;
    float wave3 = sin((position.x + position.y) * 4.0 - uTime * 0.8) * 0.02;
    vWave = wave1 + wave2 + wave3;
    
    vec3 newPosition = position + normal * vWave;
    
    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
}
`;
const toonWaterFShader = `
// fragment.glsl
varying vec2 vUv;
varying float vWave;

uniform float uTime;

// простая функция псевдо-шумового смещения
float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

void main() {
    vec2 uv = vUv;

    // псевдо-преломление (UV немного смещаются по шуму)
    vec2 distortion = vec2(
        noise(uv * 3.0 + uTime * 0.3),
        noise(uv * 3.0 - uTime * 0.25)
    ) * 0.05;
    uv += distortion;

    // цвет воды
    vec3 waterColor = mix(vec3(0.0, 0.4, 0.8), vec3(0.0, 0.7, 1.0), uv.y);

    // блики — интенсивные белые пятна
    float sparkle = pow(noise(uv * 10.0 + uTime * 0.5), 40.0);
    vec3 highlight = vec3(sparkle) * 0.8;

    // пена — по гребням волн (где vWave > 0)
    float foam = smoothstep(0.02, 0.05, vWave);
    vec3 foamColor = vec3(1.0) * foam * 0.7;

    // объединяем всё
    vec3 color = waterColor + highlight + foamColor;

    gl_FragColor = vec4(color, 1.0);
}
`;


// v2
const uniforms2 = {
  uTime: { value: 0 },
  uColorWater: { value: new THREE.Color('#009efa') },
  uColorFoam: { value: new THREE.Color('#ffffff') },
  uHighlightColorA: { value: new THREE.Color('#ffffff') },
  uHighlightColorB: { value: new THREE.Color('#40BEFA') },
}

const tWaterVert2 = `
// vertex.glsl
varying vec2 vUv;
varying float vWave;

uniform float uTime;

void main() {
    vUv = uv;
    
    // создаём псевдо-волны с разной амплитудой и частотой
    float wave1 = sin(position.x * 2.0 + uTime * 1.5) * 0.05;
    float wave2 = sin(position.y * 3.0 + uTime * 1.2) * 0.03;
    float wave3 = sin((position.x + position.y) * 4.0 - uTime * 0.8) * 0.02;
    vWave = wave1 + wave2 + wave3;
    
    // vec3 newPosition = position + normal * vWave;
    vec3 newPosition = position;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
}
`;

const tWaterFrag2 = `

  uniform float uTime;
  uniform vec3 uColorWater;
  uniform vec3 uColorFoam;
  uniform vec3 uHighlightColorA;
  uniform vec3 uHighlightColorB;

  varying vec2 vUv;

  ${SIMPLEX}

  float layeredNoise(vec2 uv, float time) {
    float n = 0.0;
    n += snoise(vec3(uv * 2.5, time * 0.2)) * 2.5;
    n += snoise(vec3(uv * 5.0, -time * 0.15)) * 0.3;
    n += snoise(vec3(uv * 10.0, time * 0.05)) * 0.2;
    return n * 0.5 + 0.5; // normalize noise from [-1,1] to [0,1]
  }

  vec3 dynamicHighlights(vec2 uv, float time) {
    float highlightPattern = snoise(vec3(uv * 1.5, time * 0.3));
    highlightPattern = smoothstep(0.3, 0.7, highlightPattern * 0.5 + 0.5);

    float highlightPattern2 = snoise(vec3(uv * 3.0, -time * 0.25));
    highlightPattern2 = smoothstep(0.4, 0.6, highlightPattern2 * 0.5 + 0.5);

    float combinedHighlights = highlightPattern * highlightPattern2;

    vec3 highlightColor = mix(uHighlightColorA, uHighlightColorB, sin(time * 0.5) * 0.5 + 0.5);
    return highlightColor * combinedHighlights;
  }

  void main() {
    vec2 uv = vUv;
    uv.x *= 4.0;
    uv.x += uTime * 0.05; // Animate UVs for wave effect
    uv.y += uTime * 0.01; // Slight vertical movement for UVs
    float waves = layeredNoise(uv, uTime);

    float foam = smoothstep(0.4, 0.5, waves) - smoothstep(0.5, 0.6, waves);

    vec3 highlights = dynamicHighlights(vUv, uTime * .4);

    vec3 color = mix(uColorWater, uColorFoam, foam * .5);
    color += highlights * .2; // Add highlights to the water color

    // Лёгкая равномерная прозрачность плейна
    float alphaNoise = smoothstep(0.4, 0.6, waves) * 0.1 + 0.9;

    vec3 baseColor = mix(color, uColorWater, foam);
    baseColor += foam * .4;

    baseColor = mix(uColorWater, baseColor, foam + .5);

    vec2 uv2 = uv;
    uv2.x -= 0.1; // Slight horizontal movement for UVs
    uv2.y -= 0.1; // Slight vertical movement for UVs
    float waves2 = layeredNoise(uv2, uTime * .6);

    float foam2 = (smoothstep(0.3, 0.5, waves2) - smoothstep(0.5, 0.6, waves2)) * 0.3;

    vec3 higlights2 = dynamicHighlights(vUv, uTime * .4);

    vec3 color2 = mix(uColorWater, uColorFoam, foam2 * .5);
    color2 += higlights2 * .2; // Add highlights to the water color

    // Лёгкая равномерная прозрачность плейна
    float alphaNoise2 = smoothstep(0.4, 0.6, waves2) * 0.1 + 0.9;

    vec3 baseColor2 = mix(color2, uColorWater, foam2);
    baseColor2 += foam2 * .4;

    baseColor2 = mix(uColorWater, baseColor2, foam2 + .5);

    // Combine both layers with alpha blending
    baseColor = mix(baseColor, baseColor2, 0.5);

    gl_FragColor = vec4(baseColor, 1.);
  }
`

// v3
const uniforms3 = {
  uTime: { value: 0 },
}

const tWaterVert3 = `
uniform float uTime;

varying vec2 vUv;
varying float vWave;

void main() {
    vUv = uv;
    // стандарт
    // gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);

    // волны
    // создаём псевдо-волны с разной амплитудой и частотой
    float wave1 = sin(position.x * 2.0 - uTime * 1.5) * 0.05;
    float wave2 = sin(position.y * 3.0 - uTime * 2.2) * 0.03;
    float wave3 = sin((position.x + position.y) * 4.0 - uTime * 1.8) * 0.02;
    vWave = wave1 + wave2 + wave3;
    
    vec3 newPosition = position + normal * vWave;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
}
`;

const tWaterFrag3 = `

  uniform float uTime;

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    uv.x *= 2.0;
    uv.y *= 2.;
    uv.x -= uTime * 0.1; // Animate UVs for wave effect
    // uv.y += uTime * 0.01; // Slight vertical movement for UVs
   
    vec4 texture_color = vec4(0.192156862745098, 0.6627450980392157, 0.9333333333333333, .6);
    
    vec4 k = vec4(uTime) * .8;
	  k.xy = uv * 7.0;
    float val1 = length(0.5 - fract(k.xyw *= mat3(vec3(-2.0,-1.0,0.0), vec3(3.0,-1.0,1.0), vec3(1.0,-1.0,-1.0))*0.5));
    float val2 = length(0.5 - fract(k.xyw *= mat3(vec3(-2.0,-1.0,0.0), vec3(3.0,-1.0,1.0), vec3(1.0,-1.0,-1.0))*0.2));
    float val3 = length(0.5 - fract(k.xyw *= mat3(vec3(-2.0,-1.0,0.0), vec3(3.0,-1.0,1.0), vec3(1.0,-1.0,-1.0))*0.5));
    vec4 color = vec4 ( pow(min(min(val1,val2),val3), 6.0) * 10.0 ) + texture_color;
    // color.a = .5;

    gl_FragColor = color;
  }
`

const waterUniforms = {
  uTime: { value: 0 },
  uFlowMap: { value: new THREE.TextureLoader().load('textures/flowMap.png') },
  uDepthMap: { value: new THREE.TextureLoader().load('textures/waterDepthMap.png') },
  uNoiseTex: { value: new THREE.TextureLoader().load('textures/noise.png') },
  uBaseColor: { value: new THREE.Color(0x4aa5d0) }, // цвет воды
  uFoamColor: { value: new THREE.Color(0xffffff) },
  uDeepColor: { value: new THREE.Color(0x003355) },
};



const waterMaterial = new THREE.ShaderMaterial({
  uniforms: waterUniforms,
  vertexShader: /* glsl */`
    varying vec2 vUv;
    varying vec3 vWorldPos;

    void main() {
      vUv = uv;
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: /* glsl */`
    uniform float uTime;
    uniform sampler2D uFlowMap;
    uniform sampler2D uDepthMap;
    uniform sampler2D uNoiseTex;
    uniform vec3 uBaseColor;
    uniform vec3 uFoamColor;
    uniform vec3 uDeepColor;

    varying vec2 vUv;
    varying vec3 vWorldPos;

    // простая 2D-шум функция
    float noise(vec2 p) {
      return texture2D(uNoiseTex, p).r;
    }

    void main() {
      // читаем flow map (RGB → направление XY)
      vec3 flow = texture2D(uFlowMap, vUv).rgb;
      vec2 flowDir = normalize(flow.rg * 2.0 - 1.0);

      // смещение UV по потоку
      vec2 flowUV = vUv + flowDir * uTime * 0.05;

      // читаем depth map (чем темнее — глубже)
      float depth = texture2D(uDepthMap, vUv).r;

      // вычисляем береговую зону (где мелко)
      float shore = smoothstep(0.15, 0.4, 1.0 - depth); // 0.15→0.4 — зона берега

      // динамическая пена с шумом
      float foamNoise = noise(flowUV * 6.0 + uTime * 0.5);
      float foam = smoothstep(0.6, 0.8, foamNoise + shore * 0.9);

      // цвет воды — плавный переход от базового к глубокому
      vec3 waterColor = mix(uBaseColor, uDeepColor, depth);

      // добавим слегка анимированное течение
      float wave = noise(flowUV * 3.0 + uTime * 0.2) * 0.05;
      waterColor *= 1.0 + wave;

      // смешиваем с пеной
      vec3 finalColor = mix(waterColor, uFoamColor, foam);

      gl_FragColor = vec4(finalColor, 1.0);
    }
  `,
  transparent: false,
});

export class CubeScene extends BasicScene {

  constructor() {
    super(SceneNames.CubeScene, {
      initRender: true,
      initScene: true,
      initCamera: true
    });
  }

  protected onInit() {
    this.initObjects();
    this.initInputs();
    this.initDebug();
  }

  private initObjects() {

    const loader = ThreeLoader.getInstance();

    let light = new THREE.DirectionalLight(0xffffff, 2);
    light.position.set(1, 1, 1).multiplyScalar(100);
    this._scene.add(light, new THREE.AmbientLight(0xffffff, 1.));

    // sand
    const sandTexture = loader.getTexture(TextureAlias.sand);
    sandTexture.wrapS = THREE.RepeatWrapping;
    sandTexture.wrapT = THREE.RepeatWrapping;
    sandTexture.repeat.x = 10;
    sandTexture.repeat.y = 10;
    const sand = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshLambertMaterial({
        map: sandTexture
      })
    );
    sand.position.y = -2;
    sand.rotation.x = -Math.PI / 2;
    this._scene.add(sand);

    // v1
    // const waterMaterial = new THREE.ShaderMaterial({
    //   vertexShader: toonWaterVShader,
    //   fragmentShader: toonWaterFShader,
    //   uniforms,
    //   transparent: false,
    // });

    // const plane = new THREE.Mesh(
    //   new THREE.PlaneGeometry(10, 10, 128, 128),
    //   waterMaterial
    // );
    // plane.rotation.x = -Math.PI / 2;
    // this._scene.add(plane);

    // v3
    // const planeGeometry = new THREE.PlaneGeometry(10, 2);
    // const river = new THREE.Mesh(planeGeometry, waterMaterial);
    // this._scene.add(river);

    // v2
    // const waterMaterial = new THREE.ShaderMaterial({
    //   uniforms: uniforms2,
    //   vertexShader: tWaterVert2,
    //   fragmentShader: tWaterFrag2,
    //   // side: THREE.DoubleSide,
    //   transparent: true,
    //   depthWrite: false,
    //   depthTest: true,
    //   // blending: THREE.AdditiveBlending, // THREE.AdditiveBlending,
    //   // wireframe: true,
    // });

    // v3
    const waterMaterial = new THREE.ShaderMaterial({
      uniforms: uniforms3,
      vertexShader: tWaterVert3,
      fragmentShader: tWaterFrag3,
      // side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      // blending: THREE.AdditiveBlending, // THREE.AdditiveBlending,
      // wireframe: true,
    });

    const planeGeometry = new THREE.PlaneGeometry(40, 20, 40, 20);
    const river = new THREE.Mesh(planeGeometry, waterMaterial);
    river.rotation.x = -Math.PI / 2;
    this._scene.add(river);

  }

  private initInputs() {
    this.initCameraController({
      domElement: Params.render.canvasParent,
      camera: this._camera,
      orbitController: {
        minDist: 1,
        maxDist: Config.game.meterSize * 100,
        stopAngleTop: 10,
        stopAngleBot: 170
      }
    });
    this._cameraController.enableOrbitController();
  }

  private initDebug() {
    let axHeler = new THREE.AxesHelper(10);
    // this._scene.add(axHeler);
  }

  protected onFree() {
    super.onFree();
  }

  update(dt: number) {
    // uniforms1.uTime.value += dt * 1;
    // uniforms2.uTime.value += dt * 1;
    uniforms3.uTime.value += dt * 1;
    // waterUniforms
  }

}
