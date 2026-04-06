import { VRMExpressionManager } from '@pixiv/three-vrm'
import * as THREE from 'three'
import { PerlinNoise2D } from '@/lib/noise/perlinNoise'

/**
 * 自動瞬きを制御するクラス
 */
export class AutoBlink {
  private _expressionManager: VRMExpressionManager
  private _isAutoBlink: boolean
  private _noise: PerlinNoise2D
  private _elapsed: number

  private _eyeL: number
  private _eyeR: number
  private _active: boolean
  private _startTime: number
  private _duration: number
  private _mode: 'half' | 'one' | 'close'
  private _closeRight: boolean
  private _motionGamma: number

  private _noiseTimeScale: number
  private _noiseOffset: number
  private _minRateHz: number
  private _maxRateHz: number

  constructor(expressionManager: VRMExpressionManager) {
    this._expressionManager = expressionManager
    this._isAutoBlink = true
    this._noise = new PerlinNoise2D()
    this._elapsed = 0

    this._eyeL = 1
    this._eyeR = 1
    this._active = false
    this._startTime = 0
    this._duration = 0
    this._mode = 'close'
    this._closeRight = false
    this._motionGamma = 1

    this._noiseTimeScale = 0.07
    this._noiseOffset = 220
    this._minRateHz = 0.2
    this._maxRateHz = 0.33
  }

  /**
   * 自動瞬きをON/OFFする。
   *
   * 目を閉じている(blinkが1の)時に感情表現を入れてしまうと不自然になるので、
   * 目が開くまでの秒を返し、その時間待ってから感情表現を適用する。
   * @param isAuto
   * @returns 目が開くまでの秒
   */
  public setEnable(isAuto: boolean) {
    this._isAutoBlink = isAuto

    if (!isAuto && this._active) {
      const t = (this._elapsed - this._startTime) / this._duration
      return Math.max(0, this._duration * (1 - t))
    }

    return 0
  }

  public update(delta: number) {
    this._elapsed += delta

    if (this._active) {
      const t = (this._elapsed - this._startTime) / this._duration
      if (t >= 1) {
        this._active = false
        this._eyeL = 1
        this._eyeR = 1
      } else {
        this.applyMotion(t)
      }
    } else if (this._isAutoBlink) {
      const n = this._noise.perlin2(
        this._elapsed * this._noiseTimeScale,
        this._noiseOffset
      )
      const k = n * 0.5 + 0.5
      const triggerRate = THREE.MathUtils.lerp(
        this._minRateHz,
        this._maxRateHz,
        k
      )

      if (Math.random() < triggerRate * delta) {
        this.startBlink()
      }
    }

    this.applyExpression()
  }

  private startBlink() {
    this._active = true
    this._startTime = this._elapsed
    this._duration = THREE.MathUtils.randFloat(0.2, 0.6)
    this._motionGamma = THREE.MathUtils.randFloat(0.75, 1.35)
    this._mode = this.pickBlinkMode()
    this._closeRight = Math.random() < 0.5
  }

  private pickBlinkMode(): 'half' | 'one' | 'close' {
    const r = Math.random()
    if (r < 1 / 7) return 'half'
    if (r < 2 / 7) return 'one'
    return 'close'
  }

  private ease(x: number): number {
    return (1 - Math.cos(x * Math.PI)) * 0.5
  }

  private applyMotion(t: number): void {
    const kRaw = t < 0.5 ? this.ease(t * 2) : this.ease((1 - t) * 2)
    const k = Math.pow(kRaw, this._motionGamma)

    if (this._mode === 'half') {
      const v = 1 - 0.2 * k
      this._eyeL = v
      this._eyeR = v
      return
    }

    if (this._mode === 'one') {
      const v = 1 - k
      if (this._closeRight) {
        this._eyeR = v
        this._eyeL = 1
      } else {
        this._eyeL = v
        this._eyeR = 1
      }
      return
    }

    const v = 1 - k
    this._eyeL = v
    this._eyeR = v
  }

  private applyExpression(): void {
    const blinkL = 1 - this._eyeL
    const blinkR = 1 - this._eyeR
    const hasBlinkLeft =
      this._expressionManager.getExpression('blinkLeft') != null
    const hasBlinkRight =
      this._expressionManager.getExpression('blinkRight') != null

    if (hasBlinkLeft) this._expressionManager.setValue('blinkLeft', blinkL)
    if (hasBlinkRight) this._expressionManager.setValue('blinkRight', blinkR)

    if (!hasBlinkLeft && !hasBlinkRight) {
      this._expressionManager.setValue('blink', Math.max(blinkL, blinkR))
    }
  }
}
