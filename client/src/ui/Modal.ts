// Модальное окно — оверлей с затемнением и центрированной панелью
// Нажатие на фон закрывает модалку (если задан onClose)

import { Container, Graphics, FederatedPointerEvent } from 'pixi.js'
import { Colors } from './Theme'

export class Modal extends Container {
  private backdrop: Graphics
  private panelBg: Graphics
  private panelContainer: Container
  private contentContainer: Container
  private _contentWidth: number
  private _contentHeight: number
  private _onCloseCallback: (() => void) | null = null

  constructor(contentWidth: number, contentHeight: number) {
    super()

    this._contentWidth = contentWidth
    this._contentHeight = contentHeight

    // Затемнение на весь экран (размер обновляется при show)
    this.backdrop = new Graphics()
    this.addChild(this.backdrop)

    // Интерактивность бэкдропа — перехват нажатий
    this.backdrop.eventMode = 'static'
    this.backdrop.on('pointertap', this._onBackdropTap, this)

    // Контейнер панели
    this.panelContainer = new Container()
    this.panelContainer.eventMode = 'static'
    this.addChild(this.panelContainer)

    // Фон панели
    this.panelBg = new Graphics()
    this.panelBg.roundRect(0, 0, contentWidth, contentHeight, 41)
    this.panelBg.fill({ color: Colors.bgPanel })
    this.panelContainer.addChild(this.panelBg)

    // Контейнер для пользовательского содержимого
    this.contentContainer = new Container()
    this.panelContainer.addChild(this.contentContainer)

    // По умолчанию скрыта
    this.visible = false
  }

  /** Нажатие на затемнённый фон */
  private _onBackdropTap(_e: FederatedPointerEvent): void {
    if (this._onCloseCallback) {
      this._onCloseCallback()
    }
  }

  /** Перерисовка бэкдропа и центрирование панели */
  private _layout(screenWidth: number, screenHeight: number): void {
    this.backdrop.clear()
    this.backdrop.rect(0, 0, screenWidth, screenHeight)
    this.backdrop.fill({ color: Colors.bgOverlay, alpha: 0.7 })

    // Центрируем панель
    this.panelContainer.x = (screenWidth - this._contentWidth) / 2
    this.panelContainer.y = (screenHeight - this._contentHeight) / 2
  }

  /** Установить внутреннее содержимое */
  setContent(container: Container): void {
    this.contentContainer.removeChildren()
    this.contentContainer.addChild(container)
  }

  /** Показать модалку */
  show(screenWidth = 923, screenHeight = 2000): void {
    this._layout(screenWidth, screenHeight)
    this.visible = true
  }

  /** Скрыть модалку */
  hide(): void {
    this.visible = false
  }

  /** Установить коллбэк закрытия (нажатие на фон) */
  set onClose(callback: (() => void) | null) {
    this._onCloseCallback = callback
  }
}
