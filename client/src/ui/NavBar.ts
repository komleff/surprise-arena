// Нижняя навигационная панель — 5 кнопок (спрайты по макету Figma)
// Магазин, Скины, Играть, Журнал, Коллекция

import { Container, Text, TextStyle, Sprite, Texture, Assets, Ticker } from 'pixi.js'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const A = '/navbar/'

/** Высота навбара (по Figma: от y=1694 до низа 1920) */
export const NAV_HEIGHT = 226

// Анимация: кнопка вырастает вверх при нажатии
const ACTIVE_SCALE_Y = 1.15
const ANIM_SPEED = 5 // скорость интерполяции (чем больше — тем быстрее)

/** Описание кнопки навбара */
interface NavBtnDef {
  id: string
  icon: string
  iconW: number
  iconOffY: number // смещение иконки вверх от центра кнопки
  label: string
}

const BTN_W = 216 // 1080 / 5
const BTN_Y = 7
const LABEL_Y = 160
const FONT_SIZE = 34

const NAV_BUTTONS: NavBtnDef[] = [
  { id: 'shop',       icon: 'store_icon 1.png',      iconW: 102, iconOffY: 0,  label: 'МАГАЗИН' },
  { id: 'profile',    icon: 'skin_icon 1.png',       iconW: 94,  iconOffY: 5,  label: 'СКИНЫ' },
  { id: 'main',       icon: 'icon_sword_menu 1.png', iconW: 109, iconOffY: 0,  label: 'ИГРАТЬ' },
  { id: 'journal',    icon: 'journal_icon 1.png',    iconW: 86,  iconOffY: -2, label: 'ЖУРНАЛ' },
  { id: 'collection', icon: 'collection_icon 1.png', iconW: 99,  iconOffY: 3,  label: 'КОЛЛЕКЦИЯ' },
]

interface BtnEntry {
  id: string
  container: Container
  bg: Sprite
  content: Container
  label: Text
  bgBaseScaleY: number // исходный scaleY подложки
  bgBottomY: number    // нижний край подложки (якорь растяжения)
  currentScaleY: number
  targetScaleY: number
}

export class NavBar extends Container {
  private buttons: BtnEntry[] = []
  private _activeId = 'main'
  private _navigateCallback: ((id: string) => void) | null = null
  private _tickerFn: ((ticker: Ticker) => void) | null = null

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
    for (let i = 0; i < NAV_BUTTONS.length; i++) {
      const b = NAV_BUTTONS[i]
      const bx = BTN_W * i
      const container = new Container()
      container.eventMode = 'static'
      container.cursor = 'pointer'
      container.on('pointertap', () => this._onTap(b.id))

      // Подложка кнопки — якорь внизу, растягивается вверх
      const btnTex = t('menu_button2 1.png')
      const bg = new Sprite(btnTex)
      const bgBaseScale = (BTN_W + 2) / btnTex.width
      bg.anchor.set(0, 1)
      bg.scale.set(bgBaseScale)
      const bgH = btnTex.height * bgBaseScale
      const bgBottomY = BTN_Y + bgH
      bg.position.set(bx - 1, bgBottomY)
      container.addChild(bg)

      // Контейнер для иконки + текст (не деформируется)
      const content = new Container()
      const centerX = bx + BTN_W / 2

      // Иконка — по центру кнопки
      const iconTex = t(b.icon)
      const icon = new Sprite(iconTex)
      const iconScale = b.iconW / iconTex.width
      icon.scale.set(iconScale)
      icon.anchor.set(0.5, 0)
      icon.position.set(centerX, 29 + b.iconOffY)
      content.addChild(icon)

      // Текст — по центру кнопки
      const style: Record<string, unknown> = {
        fontFamily: FONT,
        fontSize: FONT_SIZE,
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
      label.position.set(centerX, LABEL_Y)
      content.addChild(label)

      container.addChild(content)
      this.addChild(container)
      this.buttons.push({
        id: b.id, container, bg, content, label,
        bgBaseScaleY: bgBaseScale, bgBottomY,
        currentScaleY: 1, targetScaleY: 1,
      })
    }

    this._updateTargets()
    // Сразу установить начальное состояние без анимации
    for (const btn of this.buttons) {
      btn.currentScaleY = btn.targetScaleY
      this._applyScale(btn)
    }
    this._startTicker()
  }

  private _onTap(id: string): void {
    this._activeId = id
    this._updateTargets()
    this._navigateCallback?.(id)
  }

  private _updateTargets(): void {
    for (const btn of this.buttons) {
      const isActive = btn.id === this._activeId
      btn.label.alpha = isActive ? 1 : 0.6
      btn.targetScaleY = isActive ? ACTIVE_SCALE_Y : 1
    }
  }

  private _applyScale(btn: BtnEntry): void {
    // Растягиваем только подложку по Y (от нижнего края вверх)
    btn.bg.scale.y = btn.bgBaseScaleY * btn.currentScaleY
    // Сдвигаем контент вверх на половину прироста высоты
    const baseH = btn.bg.texture.height * btn.bgBaseScaleY
    const growthPx = baseH * (btn.currentScaleY - 1)
    btn.content.y = -growthPx * 0.5
  }

  private _startTicker(): void {
    this._tickerFn = (ticker: Ticker) => {
      const dt = ticker.deltaTime / 60
      for (const btn of this.buttons) {
        if (Math.abs(btn.currentScaleY - btn.targetScaleY) < 0.002) {
          btn.currentScaleY = btn.targetScaleY
        } else {
          btn.currentScaleY += (btn.targetScaleY - btn.currentScaleY) * ANIM_SPEED * dt
        }
        this._applyScale(btn)
      }
    }
    Ticker.shared.add(this._tickerFn)
  }

  setActive(id: string): void {
    this._activeId = id
    this._updateTargets()
  }

  onNavigate(callback: (id: string) => void): void {
    this._navigateCallback = callback
  }

  destroy(): void {
    if (this._tickerFn) {
      Ticker.shared.remove(this._tickerFn)
      this._tickerFn = null
    }
    super.destroy()
  }
}
