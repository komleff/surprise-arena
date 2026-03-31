// Нижняя навигационная панель — 5 кнопок
// Магазин, Профиль, Играть, Журнал, Коллекция

import { Container, Graphics, Text, TextStyle } from 'pixi.js'
import { Colors, Fonts, Spacing } from './Theme'

/** Описание одной кнопки навбара */
interface NavItem {
  id: string
  icon: string
  label: string
}

/** Конфигурация кнопок навбара */
const NAV_ITEMS: NavItem[] = [
  { id: 'shop', icon: '🛒', label: 'Магазин' },
  { id: 'profile', icon: '👤', label: 'Профиль' },
  { id: 'main', icon: '⚔️', label: 'Играть' },
  { id: 'journal', icon: '📖', label: 'Журнал' },
  { id: 'collection', icon: '🏆', label: 'Коллекция' },
]

/** Контейнер одной кнопки навбара */
class NavButton extends Container {
  private iconText: Text
  private labelText: Text
  readonly navId: string

  constructor(item: NavItem, width: number) {
    super()
    this.navId = item.id

    // Иконка (эмодзи)
    this.iconText = new Text({
      text: item.icon,
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize: Fonts.size.lg,
        align: 'center',
      }),
    })
    this.iconText.anchor.set(0.5, 0)
    this.iconText.x = width / 2
    this.iconText.y = Spacing.xs
    this.addChild(this.iconText)

    // Подпись
    this.labelText = new Text({
      text: item.label,
      style: new TextStyle({
        fontFamily: Fonts.main,
        fontSize: Fonts.size.xs,
        fill: Colors.navInactive,
        align: 'center',
      }),
    })
    this.labelText.anchor.set(0.5, 0)
    this.labelText.x = width / 2
    this.labelText.y = Spacing.xs + Fonts.size.lg + 5
    this.addChild(this.labelText)

    // Интерактивность
    this.eventMode = 'static'
    this.cursor = 'pointer'
    this.hitArea = { contains: (x: number, y: number) => x >= 0 && x <= width && y >= 0 && y <= Spacing.navHeight }
  }

  /** Установить активное/неактивное состояние */
  setActive(active: boolean): void {
    const color = active ? Colors.navActive : Colors.navInactive
    ;(this.labelText.style as TextStyle).fill = color
  }
}

export class NavBar extends Container {
  private bg: Graphics
  private buttons: NavButton[] = []
  private _activeId: string = 'main'
  private _navigateCallback: ((id: string) => void) | null = null

  constructor(width: number) {
    super()

    // Фон навбара
    this.bg = new Graphics()
    this.bg.rect(0, 0, width, Spacing.navHeight)
    this.bg.fill({ color: Colors.navBg })
    this.addChild(this.bg)

    // Создаём кнопки навбара
    const btnWidth = width / NAV_ITEMS.length

    for (let i = 0; i < NAV_ITEMS.length; i++) {
      const item = NAV_ITEMS[i]
      const btn = new NavButton(item, btnWidth)
      btn.x = i * btnWidth
      btn.on('pointertap', () => this._onTap(item.id))
      this.addChild(btn)
      this.buttons.push(btn)
    }

    // По умолчанию активна кнопка «Играть»
    this._updateActive()
  }

  /** Обработка нажатия на кнопку */
  private _onTap(id: string): void {
    this._activeId = id
    this._updateActive()
    if (this._navigateCallback) {
      this._navigateCallback(id)
    }
  }

  /** Обновить подсветку кнопок */
  private _updateActive(): void {
    for (const btn of this.buttons) {
      btn.setActive(btn.navId === this._activeId)
    }
  }

  /** Установить активную кнопку (без вызова коллбэка) */
  setActive(id: string): void {
    this._activeId = id
    this._updateActive()
  }

  /** Подписаться на навигацию */
  onNavigate(callback: (id: string) => void): void {
    this._navigateCallback = callback
  }
}
