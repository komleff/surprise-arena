// Прогресс-бар — горизонтальная полоса заполнения
// Используется для здоровья, опыта, таймеров

import { Container, Graphics } from 'pixi.js'
import { Colors } from './Theme'

export interface ProgressBarOptions {
  bgColor?: number
  fillColor?: number
  radius?: number
}

export class ProgressBar extends Container {
  private bg: Graphics
  private fill: Graphics
  private _width: number
  private _height: number
  private _bgColor: number
  private _fillColor: number
  private _radius: number
  private _progress: number = 0

  constructor(width: number, height: number, options?: ProgressBarOptions) {
    super()

    this._width = width
    this._height = height
    this._bgColor = options?.bgColor ?? Colors.bgCard
    this._fillColor = options?.fillColor ?? Colors.cyan
    this._radius = options?.radius ?? 15

    // Фоновая дорожка
    this.bg = new Graphics()
    this.addChild(this.bg)

    // Заполнение
    this.fill = new Graphics()
    this.addChild(this.fill)

    this._drawBg()
    this._drawFill()
  }

  /** Рисуем фоновую дорожку */
  private _drawBg(): void {
    this.bg.clear()
    this.bg.roundRect(0, 0, this._width, this._height, this._radius)
    this.bg.fill({ color: this._bgColor })
  }

  /** Рисуем заполнение по текущему прогрессу */
  private _drawFill(): void {
    this.fill.clear()
    const fillWidth = this._width * this._progress
    if (fillWidth <= 0) return
    this.fill.roundRect(0, 0, fillWidth, this._height, this._radius)
    this.fill.fill({ color: this._fillColor })
  }

  /** Установить прогресс (0..1) */
  setProgress(value: number): void {
    this._progress = Math.max(0, Math.min(1, value))
    this._drawFill()
  }
}
