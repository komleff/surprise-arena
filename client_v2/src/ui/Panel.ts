// Панель — фоновый прямоугольник с закруглёнными углами
// Используется как подложка для карточек и секций

import { Container, Graphics } from 'pixi.js'
import { Colors } from './Theme'

export interface PanelOptions {
  color?: number
  radius?: number
  alpha?: number
}

export class Panel extends Container {
  private bg: Graphics
  private _width: number
  private _height: number
  private _color: number
  private _radius: number
  private _alpha: number

  constructor(width: number, height: number, options?: PanelOptions) {
    super()

    this._width = width
    this._height = height
    this._color = options?.color ?? Colors.bgPanel
    this._radius = options?.radius ?? 31
    this._alpha = options?.alpha ?? 1

    this.bg = new Graphics()
    this.addChild(this.bg)
    this._draw()
  }

  /** Перерисовка фона */
  private _draw(): void {
    this.bg.clear()
    this.bg.roundRect(0, 0, this._width, this._height, this._radius)
    this.bg.fill({ color: this._color, alpha: this._alpha })
  }

  /** Изменить размеры панели */
  resize(w: number, h: number): void {
    this._width = w
    this._height = h
    this._draw()
  }
}
