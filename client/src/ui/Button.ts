// Кнопка — основной интерактивный элемент UI
// Поддерживает состояния: обычное, нажатое, отключённое

import { Container, Graphics, Text, TextStyle, FederatedPointerEvent, Rectangle } from 'pixi.js'
import { Colors, Fonts, Spacing } from './Theme'

export interface ButtonOptions {
  width?: number
  height?: number
  color?: number
  fontSize?: number
  disabled?: boolean
}

export class Button extends Container {
  private bg: Graphics
  private _label: Text
  private _color: number
  private _width: number
  private _height: number
  private _disabled: boolean
  private _pressCallback: ((e: FederatedPointerEvent) => void) | null = null

  constructor(labelText: string, options?: ButtonOptions) {
    super()

    this._width = options?.width ?? Spacing.buttonMinWidth
    this._height = options?.height ?? Spacing.buttonHeight
    this._color = options?.color ?? Colors.btnPrimary
    this._disabled = options?.disabled ?? false

    const fontSize = options?.fontSize ?? Fonts.size.md

    // Фон кнопки
    this.bg = new Graphics()
    this.addChild(this.bg)

    // Текст кнопки
    this._label = new Text({
      text: labelText,
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize,
        fill: Colors.textWhite,
        align: 'center',
      }),
    })
    this._label.anchor.set(0.5)
    this._label.x = this._width / 2
    this._label.y = this._height / 2
    this.addChild(this._label)

    this._drawBg()

    // Интерактивность
    this.eventMode = 'static'
    this.cursor = 'pointer'
    this.hitArea = new Rectangle(0, 0, this._width, this._height)

    this.on('pointerdown', this._onPointerDown, this)
    this.on('pointerup', this._onPointerUp, this)
    this.on('pointerupoutside', this._onPointerCancel, this)
  }

  /** Перерисовка фона кнопки */
  private _drawBg(): void {
    const color = this._disabled ? Colors.btnDisabled : this._color
    this.bg.clear()
    this.bg.roundRect(0, 0, this._width, this._height, 31)
    this.bg.fill({ color })
  }

  /** Нажатие — уменьшаем масштаб */
  private _onPointerDown(_e: FederatedPointerEvent): void {
    if (this._disabled) return
    this.scale.set(0.95)
  }

  /** Отпускание внутри кнопки — возвращаем масштаб, вызываем коллбэк */
  private _onPointerUp(e: FederatedPointerEvent): void {
    if (this._disabled) return
    this.scale.set(1)
    if (this._pressCallback) {
      this._pressCallback(e)
    }
  }

  /** Отпускание вне кнопки — только возвращаем масштаб, без коллбэка */
  private _onPointerCancel(_e: FederatedPointerEvent): void {
    this.scale.set(1)
  }

  /** Установить текст кнопки */
  setLabel(text: string): void {
    this._label.text = text
  }

  /** Включить/выключить кнопку */
  setDisabled(value: boolean): void {
    this._disabled = value
    this.cursor = value ? 'default' : 'pointer'
    this._drawBg()
  }

  /** Подписаться на нажатие */
  onPress(callback: (e: FederatedPointerEvent) => void): void {
    this._pressCallback = callback
  }
}
