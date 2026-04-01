// Прокручиваемый список — вертикальный контейнер с маской
// Поддерживает тач-скроллинг (перетаскивание пальцем)

import { Container, Graphics, FederatedPointerEvent } from 'pixi.js'
import { Spacing } from './Theme'

export class ScrollableList extends Container {
  private maskGraphics: Graphics
  private content: Container
  private _listHeight: number

  // Состояние перетаскивания
  private _dragging = false
  private _lastY = 0
  private _scrollOffset = 0
  private _nextItemY = 0
  private _gap: number
  private _onScrollCb: (() => void) | null = null

  constructor(width: number, height: number, gap?: number) {
    super()

    this._listHeight = height
    this._gap = gap ?? Spacing.sm

    // Маска для обрезки содержимого
    this.maskGraphics = new Graphics()
    this.maskGraphics.rect(0, 0, width, height)
    this.maskGraphics.fill({ color: 0xffffff })
    this.addChild(this.maskGraphics)

    // Контейнер с элементами списка
    this.content = new Container()
    this.content.mask = this.maskGraphics
    this.addChild(this.content)

    // Интерактивная область для перехвата касаний
    this.eventMode = 'static'
    this.hitArea = { contains: (x: number, y: number) => x >= 0 && x <= width && y >= 0 && y <= height }

    this.on('pointerdown', this._onPointerDown, this)
    this.on('pointermove', this._onPointerMove, this)
    this.on('pointerup', this._onPointerUp, this)
    this.on('pointerupoutside', this._onPointerUp, this)
  }

  /** Добавить элемент в конец списка */
  addItem(item: Container): void {
    item.y = this._nextItemY
    this._nextItemY += item.height + this._gap
    this.content.addChild(item)
  }

  /** Текущий scroll offset */
  get scrollOffset(): number {
    return this._scrollOffset
  }

  /** Высота видимой области */
  get listHeight(): number {
    return this._listHeight
  }

  /** Коллбэк при скролле */
  onScroll(cb: () => void): void {
    this._onScrollCb = cb
  }

  /** Очистить все элементы */
  clear(): void {
    this.content.removeChildren()
    this._nextItemY = 0
    this._scrollOffset = 0
    this.content.y = 0
  }

  /** Начало перетаскивания */
  private _onPointerDown(e: FederatedPointerEvent): void {
    this._dragging = true
    this._lastY = e.globalY
  }

  /** Перемещение — скроллим содержимое */
  private _onPointerMove(e: FederatedPointerEvent): void {
    if (!this._dragging) return

    const dy = e.globalY - this._lastY
    this._lastY = e.globalY
    this._scrollOffset += dy

    // Ограничиваем прокрутку
    const contentHeight = this._nextItemY
    const minOffset = Math.min(0, this._listHeight - contentHeight)
    this._scrollOffset = Math.max(minOffset, Math.min(0, this._scrollOffset))

    this.content.y = this._scrollOffset
    this._onScrollCb?.()
  }

  /** Конец перетаскивания */
  private _onPointerUp(_e: FederatedPointerEvent): void {
    this._dragging = false
  }
}
