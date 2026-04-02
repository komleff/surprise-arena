// Тост-уведомления — всплывают сверху с сообщением об ошибке

import { Container, Graphics, Text, TextStyle, Ticker } from 'pixi.js'
import { DESIGN_WIDTH } from './Theme'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const TOAST_W = 900
const TOAST_H = 80
const TOAST_Y_HIDDEN = -TOAST_H
const TOAST_Y_VISIBLE = 40
const ANIM_SPEED = 8
const DISPLAY_TIME = 3 // секунды

interface ToastItem {
  container: Container
  targetY: number
  currentY: number
  timer: number
  phase: 'in' | 'hold' | 'out'
}

export class ToastManager extends Container {
  private toasts: ToastItem[] = []
  private tickerFn: ((ticker: Ticker) => void) | null = null

  constructor() {
    super()
    this.startTicker()
  }

  /** Показать сообщение об ошибке */
  show(message: string): void {
    const toast = new Container()

    // Фон
    const bg = new Graphics()
    bg.roundRect(0, 0, TOAST_W, TOAST_H, 16)
    bg.fill({ color: 0x1a1a2e, alpha: 0.92 })
    bg.stroke({ color: 0xff4444, width: 2 })
    toast.addChild(bg)

    // Текст
    const label = new Text({
      text: message,
      style: new TextStyle({
        fontFamily: FONT,
        fontSize: 28,
        fill: 0xffffff,
        wordWrap: true,
        wordWrapWidth: TOAST_W - 40,
      }),
    })
    label.anchor.set(0.5, 0.5)
    label.position.set(TOAST_W / 2, TOAST_H / 2)
    toast.addChild(label)

    toast.x = (DESIGN_WIDTH - TOAST_W) / 2
    toast.y = TOAST_Y_HIDDEN

    this.addChild(toast)
    this.toasts.push({
      container: toast,
      targetY: TOAST_Y_VISIBLE,
      currentY: TOAST_Y_HIDDEN,
      timer: 0,
      phase: 'in',
    })
  }

  private startTicker(): void {
    this.tickerFn = (ticker: Ticker) => {
      const dt = ticker.deltaTime / 60
      for (let i = this.toasts.length - 1; i >= 0; i--) {
        const t = this.toasts[i]

        if (t.phase === 'in') {
          t.currentY += (t.targetY - t.currentY) * ANIM_SPEED * dt
          if (Math.abs(t.currentY - t.targetY) < 1) {
            t.currentY = t.targetY
            t.phase = 'hold'
          }
        } else if (t.phase === 'hold') {
          t.timer += dt
          if (t.timer >= DISPLAY_TIME) {
            t.phase = 'out'
            t.targetY = TOAST_Y_HIDDEN
          }
        } else if (t.phase === 'out') {
          t.currentY += (t.targetY - t.currentY) * ANIM_SPEED * dt
          if (Math.abs(t.currentY - t.targetY) < 1) {
            this.removeChild(t.container)
            t.container.destroy()
            this.toasts.splice(i, 1)
            continue
          }
        }

        t.container.y = t.currentY
      }
    }
    Ticker.shared.add(this.tickerFn)
  }

  destroy(): void {
    if (this.tickerFn) {
      Ticker.shared.remove(this.tickerFn)
      this.tickerFn = null
    }
    super.destroy()
  }
}

// Глобальный экземпляр
let _instance: ToastManager | null = null

export function initToastManager(): ToastManager {
  _instance = new ToastManager()
  return _instance
}

export function showToast(message: string): void {
  _instance?.show(message)
}
