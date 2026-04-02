// Кнопка «Назад» — единый шаблон для всех экранов и оверлеев

import { Container, Sprite, Text, TextStyle, Assets } from 'pixi.js'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"

/** Создать кнопку «Назад» на основе спрайта back_button 1.png */
export async function createBackButton(onPress: () => void): Promise<Container> {
  const btn = new Container()
  btn.eventMode = 'static'
  btn.cursor = 'pointer'

  const tex = await Assets.load('/wait/back_button 1.png')
  const bgX = 44
  const bgY = 63
  let bgH = 98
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
  label.position.set(bgX + 110, bgY + bgH / 2 - 3)
  btn.addChild(label)

  // Эффект нажатия: уменьшение до 97%, действие при отпускании
  const bounds = btn.getBounds()
  const cx = bounds.x + bounds.width / 2
  const cy = bounds.y + bounds.height / 2
  btn.pivot.set(cx, cy)
  btn.position.set(cx, cy)

  let pressed = false
  btn.on('pointerdown', () => {
    pressed = true
    btn.scale.set(0.97)
  })
  btn.on('pointerup', () => {
    if (!pressed) return
    pressed = false
    btn.scale.set(1)
    onPress()
  })
  btn.on('pointerupoutside', () => {
    pressed = false
    btn.scale.set(1)
  })

  return btn
}
