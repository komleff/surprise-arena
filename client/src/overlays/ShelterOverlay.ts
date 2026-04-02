// Укрытие — fullscreen оверлей (аналогично LeaderboardOverlay)
// Покупка/отмена укрытия, таймер, варианты длительности

import { Container, Graphics, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'
import { DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'
import { profileData, isLoading, hideOverlay } from '../state/GameState'
import { metaClient } from '../api/metaClient'
import { showToast } from '../ui/Toast'
import { createBackButton } from '../ui/BackButton'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const S = '/shelter/'

/** Шаги длительности укрытия (часы) */
const HIDE_OPTIONS = [2, 4, 6, 8]
const HIDE_STEP_HOURS = 2
const HIDE_STEP_COST = 1

export class ShelterOverlay extends Container {
  private textures: Record<string, Texture> | null = null
  private contentContainer: Container | null = null
  private unsubscribes: (() => void)[] = []
  private timerInterval: ReturnType<typeof setInterval> | null = null

  constructor() {
    super()
    this.visible = false
  }

  /** Показать оверлей */
  show(): void {
    this.removeChildren()
    this.visible = true
    this.unsubscribes = []
    this.loadAssets()
  }

  /** Скрыть оверлей */
  hide(): void {
    this.visible = false
    this.contentContainer = null
    if (this.timerInterval) {
      clearInterval(this.timerInterval)
      this.timerInterval = null
    }
    for (const unsub of this.unsubscribes) unsub()
    this.unsubscribes = []
    this.removeChildren()
  }

  // =========================================================================
  // Загрузка ассетов
  // =========================================================================

  private async loadAssets(): Promise<void> {
    try {
      this.textures = await Assets.load([
        S + 'shelter_bg.png',
        S + 'shelter_header.png',
        S + 'shelter_button.png',
        S + 'shelter_icon.png',
        '/wait/back_button 1.png',
        '/main-menu/ticket.png',
      ]) as Record<string, Texture>

      this.build()
    } catch (err) {
      console.warn('[ShelterOverlay] Ошибка загрузки ассетов:', err)
    }
  }

  // =========================================================================
  // Утилиты
  // =========================================================================

  private t(name: string): Texture {
    return this.textures![S + name] as Texture
  }

  private spr(tex: Texture, x: number, y: number, w: number): Sprite {
    const s = new Sprite(tex)
    s.scale.set(w / tex.width)
    s.position.set(x, y)
    return s
  }

  private createText(str: string, opts: {
    fontSize: number
    fill: number
    letterSpacing?: number
    stroke?: { color: number; width: number }
    dropShadow?: { color: number; alpha?: number; angle: number; distance: number; blur: number }
  }): Text {
    const style: Partial<TextStyle> = {
      fontFamily: FONT,
      fontSize: opts.fontSize,
      fill: opts.fill,
      letterSpacing: opts.letterSpacing ?? 0,
      align: 'center',
    }
    if (opts.stroke) {
      style.stroke = { color: opts.stroke.color, width: opts.stroke.width }
    }
    if (opts.dropShadow) {
      (style as Record<string, unknown>).dropShadow = true;
      (style as Record<string, unknown>).dropShadowColor = opts.dropShadow.color;
      (style as Record<string, unknown>).dropShadowAlpha = opts.dropShadow.alpha ?? 1;
      (style as Record<string, unknown>).dropShadowAngle = opts.dropShadow.angle;
      (style as Record<string, unknown>).dropShadowDistance = opts.dropShadow.distance;
      (style as Record<string, unknown>).dropShadowBlur = opts.dropShadow.blur
    }
    return new Text({ text: str, style: new TextStyle(style) })
  }

  // =========================================================================
  // Построение UI
  // =========================================================================

  private build(): void {
    // === Полупрозрачный фон ===
    const overlay = new Graphics()
    overlay.rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT)
    overlay.fill({ color: 0x000000, alpha: 0.7 })
    overlay.eventMode = 'static'
    this.addChild(overlay)

    // === Фон панели (переиспользуем leaderboard_bg) ===
    this.addChild(this.spr(this.t('shelter_bg.png'), 46, 243, 984))

    // === Хедер ===
    this.addChild(this.spr(this.t('shelter_header.png'), -3, 92, 1082))

    // === Кнопка "Назад" ===
    createBackButton(() => hideOverlay()).then(btn => this.addChild(btn))

    // === Заголовок "Укрытие" ===
    const title = this.createText('Укрытие', {
      fontSize: 66, fill: 0xffffff,
      stroke: { color: 0x0a263f, width: 4 },
      dropShadow: { color: 0x061c30, angle: Math.PI / 2, distance: 5, blur: 3 },
    })
    title.anchor.set(0.5, 0.5)
    title.position.set(541, 133)
    this.addChild(title)

    // === Подзаголовок ===
    const subtitle = this.createText('Защитите яйцо от рейдов', {
      fontSize: 30, fill: 0x5a8ab9,
      stroke: { color: 0x051829, width: 2 },
    })
    subtitle.anchor.set(0.5, 0.5)
    subtitle.position.set(544, 204)
    this.addChild(subtitle)

    // === Контейнер содержимого ===
    this.contentContainer = new Container()
    this.addChild(this.contentContainer)

    // Подписка на профиль
    const unsub = profileData.subscribe(() => this.renderContent())
    this.unsubscribes.push(unsub)

    this.renderContent()
  }

  // =========================================================================
  // Содержимое (зависит от статуса укрытия)
  // =========================================================================

  private renderContent(): void {
    if (!this.contentContainer) return
    this.contentContainer.removeChildren()

    if (this.timerInterval) {
      clearInterval(this.timerInterval)
      this.timerInterval = null
    }

    const data = profileData.value
    const isHidden = data?.profile.isHidden ?? false

    if (isHidden) {
      this.renderActiveHide()
    } else {
      this.renderBuyOptions()
    }
  }

  /** Активное укрытие: статус + кнопка выхода */
  private renderActiveHide(): void {
    if (!this.contentContainer) return

    // Иконка укрытия по центру
    const icon = this.spr(this.t('shelter_icon.png'), 0, 0, 200)
    icon.anchor.set(0.5, 0)
    icon.x = DESIGN_WIDTH / 2
    icon.y = 350
    this.contentContainer.addChild(icon)

    // Статус
    const status = this.createText('Вы в укрытии', {
      fontSize: 44, fill: 0x5ddb6a,
      stroke: { color: 0x1a4a20, width: 3 },
    })
    status.anchor.set(0.5, 0.5)
    status.position.set(DESIGN_WIDTH / 2, 600)
    this.contentContainer.addChild(status)

    // Таймер
    const timerText = this.createText('Укрытие активно', {
      fontSize: 34, fill: 0xfcdf50,
      stroke: { color: 0x234862, width: 2 },
    })
    timerText.anchor.set(0.5, 0.5)
    timerText.position.set(DESIGN_WIDTH / 2, 670)
    this.contentContainer.addChild(timerText)

    const updateTimer = () => {
      const d = profileData.value
      if (!d?.profile.isHidden) {
        timerText.text = 'Укрытие истекло'
        return
      }
      timerText.text = 'Укрытие активно'
    }
    updateTimer()
    this.timerInterval = setInterval(updateTimer, 1000)

    // Кнопка "Выйти из укрытия"
    const exitBtn = this.createActionButton('Выйти из укрытия', 0xd94040, () => this.stopHide())
    exitBtn.position.set(DESIGN_WIDTH / 2, 800)
    this.contentContainer.addChild(exitBtn)
  }

  /** Варианты покупки укрытия */
  private renderBuyOptions(): void {
    if (!this.contentContainer) return

    // Подсказка
    const hint = this.createText('Укрытие защищает от рейдов других игроков', {
      fontSize: 28, fill: 0x8ba4c0,
    })
    hint.anchor.set(0.5, 0.5)
    hint.position.set(DESIGN_WIDTH / 2, 320)
    this.contentContainer.addChild(hint)

    const ticketTex = this.textures!['/main-menu/ticket.png'] as Texture

    let yPos = 400
    const cardW = 880
    const cardX = (DESIGN_WIDTH - cardW) / 2

    for (const hours of HIDE_OPTIONS) {
      const cost = Math.ceil(hours / HIDE_STEP_HOURS) * HIDE_STEP_COST

      // Фон карточки
      const card = new Graphics()
      card.roundRect(cardX, yPos, cardW, 130, 20)
      card.fill({ color: 0x0a2a4a, alpha: 0.85 })
      this.contentContainer.addChild(card)

      // Длительность
      const dur = this.createText(`${hours} часов`, {
        fontSize: 36, fill: 0xffffff,
        stroke: { color: 0x0a263f, width: 2 },
      })
      dur.anchor.set(0, 0.5)
      dur.position.set(cardX + 30, yPos + 65)
      this.contentContainer.addChild(dur)

      // Стоимость (иконка + число)
      const ticket = this.spr(ticketTex, cardX + 400, yPos + 40, 46)
      this.contentContainer.addChild(ticket)

      const costText = this.createText(`${cost}`, {
        fontSize: 34, fill: 0xfffa7e,
        dropShadow: { color: 0x442811, angle: Math.PI / 2, distance: 3, blur: 1 },
      })
      costText.anchor.set(0, 0.5)
      costText.position.set(cardX + 455, yPos + 65)
      this.contentContainer.addChild(costText)

      // Кнопка "Купить"
      const buyBtn = this.createActionButton('Купить', 0x2d8b4e, () => this.buyHide(hours))
      buyBtn.position.set(cardX + cardW - 120, yPos + 65)
      this.contentContainer.addChild(buyBtn)

      yPos += 155
    }
  }

  /** Создать интерактивную кнопку с эффектом нажатия */
  private createActionButton(label: string, color: number, action: () => void): Container {
    const btn = new Container()
    btn.eventMode = 'static'
    btn.cursor = 'pointer'

    const bg = new Graphics()
    bg.roundRect(-100, -30, 200, 60, 14)
    bg.fill({ color })
    btn.addChild(bg)

    const text = this.createText(label, {
      fontSize: 28, fill: 0xffffff,
    })
    text.anchor.set(0.5, 0.5)
    btn.addChild(text)

    // Эффект нажатия
    let pressed = false
    btn.on('pointerdown', () => {
      pressed = true
      btn.scale.set(0.97)
    })
    btn.on('pointerup', () => {
      if (!pressed) return
      pressed = false
      btn.scale.set(1)
      action()
    })
    btn.on('pointerupoutside', () => {
      pressed = false
      btn.scale.set(1)
    })

    return btn
  }

  // =========================================================================
  // Действия
  // =========================================================================

  private async buyHide(hours: number): Promise<void> {
    isLoading.value = true
    try {
      await metaClient.buyHide(hours)
      const updated = await metaClient.bootstrap()
      profileData.value = updated
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      showToast(msg)
    } finally {
      isLoading.value = false
    }
  }

  private async stopHide(): Promise<void> {
    isLoading.value = true
    try {
      await metaClient.stopHide()
      const updated = await metaClient.bootstrap()
      profileData.value = updated
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      showToast(msg)
    } finally {
      isLoading.value = false
    }
  }
}
