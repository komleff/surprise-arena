// Нижняя навигационная панель — 5 кнопок (спрайты по макету Figma)
// Магазин, Скины, Играть, Журнал, Коллекция

import { Container, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const A = '/main-menu/'

/** Высота навбара (по Figma: от y=1694 до низа 1920) */
export const NAV_HEIGHT = 226

/** Описание кнопки навбара из Figma */
interface NavBtnDef {
  id: string
  x: number
  y: number
  w: number
  icon: string
  iconX: number
  iconY: number
  iconW: number
  label: string
  labelX: number
  labelY: number
  fontSize: number
}

const NAV_BUTTONS: NavBtnDef[] = [
  { id: 'shop', x: 0, y: 7, w: 211, icon: 'store_icon 1.png', iconX: 55, iconY: 29, iconW: 102, label: 'МАГАЗИН', labelX: 106, labelY: 160, fontSize: 34 },
  { id: 'profile', x: 210, y: 7, w: 211, icon: 'skin_icon 1.png', iconX: 268, iconY: 24, iconW: 94, label: 'СКИНЫ', labelX: 316, labelY: 160, fontSize: 34 },
  { id: 'main', x: 420, y: 0, w: 239, icon: 'icon_sword_menu 1.png', iconX: 485, iconY: 21, iconW: 109, label: 'ИГРАТЬ', labelX: 540, labelY: 160, fontSize: 46 },
  { id: 'journal', x: 659, y: 7, w: 211, icon: 'journal_icon 1.png', iconX: 724, iconY: 31, iconW: 86, label: 'ЖУРНАЛ', labelX: 766, labelY: 160, fontSize: 34 },
  { id: 'collection', x: 869, y: 7, w: 211, icon: 'collection_icon 1.png', iconX: 930, iconY: 26, iconW: 99, label: 'КОЛЛЕКЦИЯ', labelX: 977, labelY: 155, fontSize: 34 },
]

export class NavBar extends Container {
  private buttons: { id: string; container: Container; label: Text }[] = []
  private _activeId = 'main'
  private _navigateCallback: ((id: string) => void) | null = null
  constructor(_width: number) {
    super()
    this.loadAssets()
  }

  private async loadAssets(): Promise<void> {
    try {
      const textures = await Assets.load([
        A + 'menu_button2 1.png',
        A + 'store_icon 1.png',
        A + 'skin_icon 1.png',
        A + 'icon_sword_menu 1.png',
        A + 'journal_icon 1.png',
        A + 'collection_icon 1.png',
      ]) as Record<string, Texture>

      const t = (name: string) => textures[A + name] as Texture
      this.build(t)
    } catch (err) {
      console.warn('[NavBar] Ошибка загрузки ассетов:', err)
    }
  }

  private build(t: (n: string) => Texture): void {
    for (const b of NAV_BUTTONS) {
      const container = new Container()
      container.eventMode = 'static'
      container.cursor = 'pointer'
      container.on('pointertap', () => this._onTap(b.id))

      // Подложка кнопки
      const btnTex = t('menu_button2 1.png')
      const bg = new Sprite(btnTex)
      bg.scale.set(b.w / btnTex.width)
      bg.position.set(b.x, b.y)
      container.addChild(bg)

      // Иконка
      const iconTex = t(b.icon)
      const icon = new Sprite(iconTex)
      icon.scale.set(b.iconW / iconTex.width)
      icon.position.set(b.iconX, b.iconY)
      container.addChild(icon)

      // Текст
      const style: Record<string, unknown> = {
        fontFamily: FONT,
        fontSize: b.fontSize,
        fill: 0xe5f3eb,
        fontWeight: 'bold',
        letterSpacing: 2,
        align: 'center',
        dropShadow: true,
        dropShadowColor: 0x092343,
        dropShadowAlpha: 0.51,
        dropShadowAngle: Math.PI / 2,
        dropShadowDistance: 3,
        dropShadowBlur: 0,
      }
      const label = new Text({
        text: b.label,
        style: new TextStyle(style as Partial<TextStyle>),
      })
      label.anchor.set(0.5, 0.5)
      label.position.set(b.labelX, b.labelY)
      container.addChild(label)

      this.addChild(container)
      this.buttons.push({ id: b.id, container, label })
    }

    this._updateActive()
  }

  private _onTap(id: string): void {
    this._activeId = id
    this._updateActive()
    this._navigateCallback?.(id)
  }

  private _updateActive(): void {
    for (const btn of this.buttons) {
      const isActive = btn.id === this._activeId
      btn.label.alpha = isActive ? 1 : 0.6
    }
  }

  setActive(id: string): void {
    this._activeId = id
    this._updateActive()
  }

  onNavigate(callback: (id: string) => void): void {
    this._navigateCallback = callback
  }
}
