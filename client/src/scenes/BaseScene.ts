// Базовый класс сцены — все экраны наследуют от него
import { Container } from 'pixi.js'

export abstract class BaseScene extends Container {
  /** Размеры рабочей области (устанавливаются SceneManager) */
  protected screenWidth = 0
  protected screenHeight = 0

  /** Вызывается при показе сцены */
  onEnter(): void { /* переопределяется в наследниках */ }

  /** Вызывается при скрытии сцены */
  onExit(): void { /* переопределяется в наследниках */ }

  /** Обновление размеров при ресайзе */
  resize(w: number, h: number): void {
    this.screenWidth = w
    this.screenHeight = h
  }

  /** Обновление каждый кадр (опционально) */
  update(_dt: number): void { /* переопределяется при необходимости */ }

  /** Очистка ресурсов */
  dispose(): void {
    this.removeAllListeners()
    this.removeChildren()
  }
}
