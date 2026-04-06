import * as THREE from 'three'
import { VRM } from '@pixiv/three-vrm'
import { PerlinNoise2D } from '@/lib/noise/perlinNoise'

type Sway = {
  x: number
  z: number
}

const HEAD_SWAY_AMPLITUDE_DEG = 6
const HEAD_SWAY_NOISE_TIME_SCALE = 0.22
const HEAD_SWAY_NOISE_OFFSET = 560
const HEAD_TILT_AMPLITUDE_DEG = 6
const HEAD_TILT_NOISE_TIME_SCALE = 0.17
const HEAD_TILT_NOISE_OFFSET = 840

const HAND_RELAX_POSE_DEG = {
  left: {
    Index: {
      Proximal: { x: 8, y: 10, z: 20 },
      Intermediate: { x: 10, y: -8, z: 20 },
      Distal: { x: 8, y: 6, z: 20 },
    },
    Middle: {
      Proximal: { x: 7, y: 8, z: 20 },
      Intermediate: { x: 9, y: -6, z: 20 },
      Distal: { x: 7, y: 5, z: 20 },
    },
    Ring: {
      Proximal: { x: 6, y: 7, z: 20 },
      Intermediate: { x: 8, y: -5, z: 20 },
      Distal: { x: 6, y: 4, z: 20 },
    },
    Little: {
      Proximal: { x: 5, y: 6, z: 20 },
      Intermediate: { x: 7, y: -4, z: 20 },
      Distal: { x: 5, y: 3, z: 20 },
    },
    Thumb: {
      Metacarpal: { x: 26, y: 28, z: 10 },
      Proximal: { x: 28, y: 22, z: 10 },
      Distal: { x: 26, y: 20, z: 10 },
    },
  },
  right: {
    Index: {
      Proximal: { x: 8, y: -10, z: -20 },
      Intermediate: { x: 10, y: 8, z: -20 },
      Distal: { x: 8, y: -6, z: -20 },
    },
    Middle: {
      Proximal: { x: 7, y: -8, z: -20 },
      Intermediate: { x: 9, y: 6, z: -20 },
      Distal: { x: 7, y: -5, z: -20 },
    },
    Ring: {
      Proximal: { x: 6, y: -7, z: -20 },
      Intermediate: { x: 8, y: 5, z: -20 },
      Distal: { x: 6, y: -4, z: -20 },
    },
    Little: {
      Proximal: { x: 5, y: -6, z: -20 },
      Intermediate: { x: 7, y: 4, z: -20 },
      Distal: { x: 5, y: -3, z: -20 },
    },
    Thumb: {
      Metacarpal: { x: 26, y: -28, z: -10 },
      Proximal: { x: 28, y: -22, z: -10 },
      Distal: { x: 26, y: -20, z: -10 },
    },
  },
} as const

export class BodyIdleController {
  private _noise: PerlinNoise2D
  private _x: number
  private _z: number
  private _xVel: number
  private _zVel: number
  private _lastJerkTime: number

  constructor() {
    this._noise = new PerlinNoise2D()
    this._x = 0
    this._z = 0
    this._xVel = 0
    this._zVel = 0
    this._lastJerkTime = 0
  }

  private fbm(
    t: number,
    octaves = 3,
    lacunarity = 2,
    persistence = 0.5,
    yOffset = 0
  ): number {
    let value = 0
    let amp = 1
    let freq = 1
    let maxVal = 0

    for (let i = 0; i < octaves; i++) {
      value += amp * this._noise.perlin2(t * freq, yOffset)
      maxVal += amp
      amp *= persistence
      freq *= lacunarity
    }

    return maxVal > 0 ? value / maxVal : 0
  }

  private spring(
    current: number,
    velocity: number,
    target: number,
    damping: number,
    dt: number
  ): [number, number] {
    const accel = (target - current) * 2 - velocity * damping
    const nextVelocity = THREE.MathUtils.clamp(velocity + accel * dt, -5, 5)
    const nextCurrent = current + nextVelocity * dt
    return [nextCurrent, nextVelocity]
  }

  public update(elapsed: number, dt: number): Sway {
    let baseX = this.fbm(elapsed * 0.6, 3, 2, 0.5, 0) * 20
    let baseZ = this.fbm(elapsed * 0.6, 3, 2, 0.5, 100) * 20

    if (elapsed - this._lastJerkTime > 1 && Math.random() < 0.05) {
      baseX *= -THREE.MathUtils.randFloat(4, 8)
      baseZ *= -THREE.MathUtils.randFloat(4, 8)
      this._lastJerkTime = elapsed
    }

    ;[this._x, this._xVel] = this.spring(this._x, this._xVel, baseX, 0.1, dt)
    ;[this._z, this._zVel] = this.spring(this._z, this._zVel, baseZ, 0.1, dt)

    return { x: this._x, z: this._z }
  }
}

let sharedNoise: PerlinNoise2D | null = null

function getSharedNoise(): PerlinNoise2D {
  if (sharedNoise == null) {
    sharedNoise = new PerlinNoise2D()
  }
  return sharedNoise
}

export function applyIdlePosture(vrm: VRM, sway: Sway, elapsed: number): void {
  const hips = vrm.humanoid?.getNormalizedBoneNode('hips')
  const spine = vrm.humanoid?.getNormalizedBoneNode('spine')
  const chest = vrm.humanoid?.getNormalizedBoneNode('chest')
  const neck = vrm.humanoid?.getNormalizedBoneNode('neck')
  const head = vrm.humanoid?.getNormalizedBoneNode('head')
  const noise = getSharedNoise()

  if (hips) {
    hips.rotation.z = THREE.MathUtils.degToRad(sway.x * 0.1)
    hips.rotation.x = THREE.MathUtils.degToRad(sway.z * 0.04)
  }

  if (spine) {
    spine.rotation.z = THREE.MathUtils.degToRad(sway.x * 0.18)
    spine.rotation.x = THREE.MathUtils.degToRad(sway.z * 0.06)
  }

  if (chest) {
    chest.rotation.z = THREE.MathUtils.degToRad(sway.x * 0.22)
    chest.rotation.x = THREE.MathUtils.degToRad(sway.z * 0.08)
  }

  if (head) {
    const headYawNoise = noise.perlin2(
      elapsed * HEAD_SWAY_NOISE_TIME_SCALE,
      HEAD_SWAY_NOISE_OFFSET
    )
    head.rotation.y = THREE.MathUtils.degToRad(
      headYawNoise * HEAD_SWAY_AMPLITUDE_DEG
    )

    const headTiltNoise = noise.perlin2(
      elapsed * HEAD_TILT_NOISE_TIME_SCALE,
      HEAD_TILT_NOISE_OFFSET
    )
    head.rotation.z = THREE.MathUtils.degToRad(
      headTiltNoise * HEAD_TILT_AMPLITUDE_DEG
    )
  }

  if (neck) {
    const neckTiltNoise = noise.perlin2(
      elapsed * HEAD_TILT_NOISE_TIME_SCALE,
      HEAD_TILT_NOISE_OFFSET + 77
    )
    neck.rotation.z = THREE.MathUtils.degToRad(
      neckTiltNoise * (HEAD_TILT_AMPLITUDE_DEG * 0.5)
    )
  }
}

export function applyInitialAPose(vrm: VRM): void {
  const leftUpperArm = vrm.humanoid?.getNormalizedBoneNode('leftUpperArm')
  const rightUpperArm = vrm.humanoid?.getNormalizedBoneNode('rightUpperArm')

  if (leftUpperArm) {
    leftUpperArm.rotation.z = THREE.MathUtils.degToRad(75)
  }

  if (rightUpperArm) {
    rightUpperArm.rotation.z = THREE.MathUtils.degToRad(-75)
  }

  applyFingerRelaxPose(vrm, 'left')
  applyFingerRelaxPose(vrm, 'right')
}

function addRotationX(
  node: THREE.Object3D | null | undefined,
  degree: number
): void {
  if (!node) return
  node.rotation.x += THREE.MathUtils.degToRad(degree)
}

function addRotationY(
  node: THREE.Object3D | null | undefined,
  degree: number
): void {
  if (!node) return
  node.rotation.y += THREE.MathUtils.degToRad(degree)
}

function addRotationZ(
  node: THREE.Object3D | null | undefined,
  degree: number
): void {
  if (!node) return
  node.rotation.z += THREE.MathUtils.degToRad(degree)
}

function addRotation(
  node: THREE.Object3D | null | undefined,
  rotDeg?: { x?: number; y?: number; z?: number }
): void {
  if (!node || !rotDeg) return
  if (rotDeg.x) addRotationX(node, rotDeg.x)
  if (rotDeg.y) addRotationY(node, rotDeg.y)
  if (rotDeg.z) addRotationZ(node, rotDeg.z)
}

function applyFingerRelaxPose(vrm: VRM, side: 'left' | 'right'): void {
  const handPose = HAND_RELAX_POSE_DEG[side]
  const prefix = side === 'left' ? 'left' : 'right'

  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}IndexProximal` as never),
    handPose.Index.Proximal
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}IndexIntermediate` as never),
    handPose.Index.Intermediate
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}IndexDistal` as never),
    handPose.Index.Distal
  )

  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}MiddleProximal` as never),
    handPose.Middle.Proximal
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}MiddleIntermediate` as never),
    handPose.Middle.Intermediate
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}MiddleDistal` as never),
    handPose.Middle.Distal
  )

  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}RingProximal` as never),
    handPose.Ring.Proximal
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}RingIntermediate` as never),
    handPose.Ring.Intermediate
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}RingDistal` as never),
    handPose.Ring.Distal
  )

  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}LittleProximal` as never),
    handPose.Little.Proximal
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}LittleIntermediate` as never),
    handPose.Little.Intermediate
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}LittleDistal` as never),
    handPose.Little.Distal
  )

  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}ThumbMetacarpal` as never),
    handPose.Thumb.Metacarpal
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}ThumbProximal` as never),
    handPose.Thumb.Proximal
  )
  addRotation(
    vrm.humanoid?.getNormalizedBoneNode(`${prefix}ThumbDistal` as never),
    handPose.Thumb.Distal
  )
}
