// Базовый класс сцены — все экраны наследуют от него
import { Container, Sprite, Text, TextStyle, Assets } from 'pixi.js'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"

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

  /** Кнопка «Назад» на основе спрайта back_button 1.png (стиль из Figma) */
  protected async createBackBtn(onPress: () => void): Promise<Container> {
    const btn = new Container()
    btn.eventMode = 'static'
    btn.cursor = 'pointer'

    const tex = await Assets.load('/wait/back_button 1.png')
    const bgX = 44
    const bgY = 63
    let bgH = 98 // fallback
    if (tex) {
      const bg = new Sprite(tex)
      const s = 200 / tex.width
      bg.scale.set(s)
      bg.position.set(bgX, bgY)
      bgH = tex.height * s
      btn.addChild(bg)
    }

    const style: Record<string, unknown> = {
      fontFamily: FONT,
      fontSize: 37,
      fill: 0xf9fade,
      fontWeight: 'bold',
      letterSpacing: 2,
      dropShadow: true,
      dropShadowColor: 0x841023,
      dropShadowAngle: Math.PI / 2,
      dropShadowDistance: 3,
      dropShadowBlur: 1,
    }
    const label = new Text({
      text: 'Назад',
      style: new TextStyle(style as Partial<TextStyle>),
    })
    label.anchor.set(0.5, 0.5)
    label.position.set(bgX + 100, bgY + bgH / 2)
    btn.addChild(label)

    btn.on('pointerdown', onPress)
    return btn
  }

  /** Очистка ресурсов */
  dispose(): void {
    this.removeAllListeners()
    this.removeChildren()
  }
}
