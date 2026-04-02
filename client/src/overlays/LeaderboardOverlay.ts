// Таблица лидеров — fullscreen оверлей по макету Figma (1080×1920)
// Хедер → подзаголовок → колонки → прокручиваемый список → своя позиция внизу

import { Container, Graphics, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'
import { ScrollableList } from '../ui/ScrollableList'
import { DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'
import { profileData, pushScreen, isLoading, hideOverlay } from '../state/GameState'
import { metaClient } from '../api/metaClient'
import * as DuelClient from '../services/DuelClient'
import type { LeaderboardEntry } from '@surprise-arena/shared'
import { showToast } from '../ui/Toast'
import { createBackButton } from '../ui/BackButton'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const L = '/leaders/'

// Размеры строк из Figma
const ROW_W = 948
const ROW_H = 120
const ROW_GAP = 10
const ROW_X = 60

// Цвета аватар-заглушек
const AVATAR_COLORS = [0xf59e0b, 0x8b5cf6, 0x22c55e, 0xef4444, 0x3b82f6, 0xec4899]

export class LeaderboardOverlay extends Container {
  private scrollList: ScrollableList | null = null
  private selfRowPinned: Container | null = null
  private selfRowInList: Container | null = null
  private selfRowListY = 0
  private textures: Record<string, Texture> | null = null

  constructor() {
    super()
    this.visible = false
  }

  /** Показать оверлей и загрузить данные */
  show(): void {
    this.removeChildren()
    this.visible = true
    this.loadAssets()
  }

  /** Скрыть оверлей */
  hide(): void {
    this.visible = false
    this.scrollList = null
    this.selfRowPinned = null
    this.selfRowInList = null
    this.removeChildren()
  }

  // =========================================================================
  // Загрузка ассетов
  // =========================================================================

  private async loadAssets(): Promise<void> {
    try {
      this.textures = await Assets.load([
        L + 'leaderboard_bg.png',
        L + 'leaderboard_header.png',
        '/wait/back_button 1.png',
        L + 'line_first_place.png',
        L + 'line_second_place.png',
        L + 'line_third_place.png',
        L + 'line_4.png',
        L + 'player.png',
        L + 'attack_button.png',
        L + 'Прямоугольник 624.png',
        L + 'Эллипс 782.png',
        '/main-menu/ticket.png',
      ]) as Record<string, Texture>

      this.build()
      this.loadData()
    } catch (err) {
      console.warn('[LeaderboardOverlay] Ошибка загрузки ассетов:', err)
    }
  }

  // =========================================================================
  // Утилиты
  // =========================================================================

  /** Получить текстуру по имени из папки leaders */
  private t(name: string): Texture {
    return this.textures![L + name] as Texture
  }

  /** Создать спрайт по Figma-координатам (1:1 с дизайном) */
  private spr(tex: Texture, x: number, y: number, w: number): Sprite {
    const s = new Sprite(tex)
    s.scale.set(w / tex.width)
    s.position.set(x, y)
    return s
  }

  /** Создать текст с точными стилями из Figma */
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
    // === Полупрозрачный оверлей ===
    const overlay = new Graphics()
    overlay.rect(0, 0, DESIGN_WIDTH, DESIGN_HEIGHT)
    overlay.fill({ color: 0x000000, alpha: 0.7 })
    overlay.eventMode = 'static'
    this.addChild(overlay)

    // === Фон панели: Figma (46, 243, w=984, h=1407) ===
    this.addChild(this.spr(this.t('leaderboard_bg.png'), 46, 243, 984))

    // === Хедер: Figma (-3, 92, w=1082) ===
    this.addChild(this.spr(this.t('leaderboard_header.png'), -3, 92, 1082))

    // === Кнопка "Назад" ===
    createBackButton(() => hideOverlay()).then(btn => this.addChild(btn))

    // === Заголовок "Таблица лидеров" ===
    // Figma: cx=541, cy=133.3, size=65.55, fill=#ffffff, stroke=#0a263f w=4, shadow=#061c30
    const title = this.createText('Таблица лидеров', {
      fontSize: 66, fill: 0xffffff,
      stroke: { color: 0x0a263f, width: 4 },
      dropShadow: { color: 0x061c30, angle: Math.PI / 2, distance: 5, blur: 3 },
    })
    title.anchor.set(0.5, 0.5)
    title.position.set(541, 133)
    this.addChild(title)

    // === Подзаголовок ===
    // Figma: cx=543.6, cy=203.5, size=30.08, fill=#5a8ab9, stroke=#051829 w=2
    const subtitle = this.createText('Чем выше цель, тем дороже рейд!', {
      fontSize: 30, fill: 0x5a8ab9,
      stroke: { color: 0x051829, width: 2 },
    })
    subtitle.anchor.set(0.5, 0.5)
    subtitle.position.set(544, 204)
    this.addChild(subtitle)

    // === Фон заголовков колонок: Figma (66, 264, w=935, h=58) ===
    this.addChild(this.spr(this.t('Прямоугольник 624.png'), 66, 264, 935))

    // === Разделители колонок: Figma x=214, 623, 725, y=273, w=2, h=43 ===
    const divTex = this.t('Эллипс 782.png')
    for (const dx of [214, 623, 725]) {
      this.addChild(this.spr(divTex, dx, 273, 2))
    }

    // === Тексты заголовков колонок: Figma size=25, color=#52779d, text-center ===
    const colHeaders = [
      { text: 'Ранг', cx: 140, cy: 296 },
      { text: 'Ник', cx: 419, cy: 296 },
      { text: 'Вес', cx: 675, cy: 296 },
      { text: 'Стоимость рейда', cx: 864, cy: 295 },
    ]
    for (const col of colHeaders) {
      const label = this.createText(col.text, { fontSize: 25, fill: 0x52779d })
      label.anchor.set(0.5, 0.5)
      label.position.set(col.cx, col.cy)
      this.addChild(label)
    }

    // === Прокручиваемый список строк ===
    const listY = 347
    const listBottom = 1640 // leaderboard_bg: y=243 + h=1407 - 10px отступ
    const listH = listBottom - listY

    this.scrollList = new ScrollableList(ROW_W, listH, ROW_GAP)
    this.scrollList.x = ROW_X
    this.scrollList.y = listY
    this.scrollList.onScroll(() => this.updateSelfRowVisibility())
    this.addChild(this.scrollList)

    // === Закреплённая строка игрока (поверх списка, внизу панели) ===
    this.selfRowPinned = new Container()
    this.selfRowPinned.x = ROW_X
    this.selfRowPinned.y = listBottom - ROW_H
    this.selfRowPinned.visible = false
    this.addChild(this.selfRowPinned)
  }

  // =========================================================================
  // Загрузка данных
  // =========================================================================

  private async loadData(): Promise<void> {
    isLoading.value = true
    try {
      const entries = await metaClient.getLeaderboard()
      this.renderEntries(entries)
    } catch (err) {
      console.error('[LeaderboardOverlay] Ошибка загрузки:', err)
    } finally {
      isLoading.value = false
    }
  }

  private renderEntries(entries: LeaderboardEntry[]): void {
    if (!this.scrollList) return
    this.scrollList.clear()
    this.selfRowInList = null

    // Все записи идут в общий список (включая свою)
    let selfEntry: LeaderboardEntry | null = null
    for (const entry of entries) {
      const isSelf = entry.isSelf || entry.profileId === profileData.value?.profile.id
      const row = this.buildRow(entry, isSelf)
      this.scrollList.addItem(row)

      if (isSelf) {
        selfEntry = entry
        this.selfRowInList = row
        this.selfRowListY = row.y
      }
    }

    // Закреплённая копия для пиннинга
    if (selfEntry && this.selfRowPinned) {
      this.selfRowPinned.removeChildren()
      const pinnedRow = this.buildRow({ ...selfEntry, isSelf: true }, true)
      this.selfRowPinned.addChild(pinnedRow)
    }

    this.updateSelfRowVisibility()
  }

  // =========================================================================
  // Строка рейтинга
  // =========================================================================

  private buildRow(entry: LeaderboardEntry, isSelf: boolean): Container {
    const row = new Container()
    const cy = ROW_H / 2

    // --- Фон строки ---
    const bgTex = isSelf ? this.t('player.png') : this.t('line_4.png')
    row.addChild(this.spr(bgTex, 0, 0, ROW_W))

    // --- Медаль для топ-3 (накладка поверх line_4) ---
    const medalMap: Record<number, string> = {
      1: 'line_first_place.png',
      2: 'line_second_place.png',
      3: 'line_third_place.png',
    }
    if (!isSelf && medalMap[entry.position]) {
      const medalTex = this.t(medalMap[entry.position])
      const medal = new Sprite(medalTex)
      // Первое место чуть меньше чтобы не выпирало
      const medalScale = entry.position === 1
        ? (ROW_H * 0.9) / medalTex.height
        : ROW_H / medalTex.height
      medal.scale.set(medalScale)
      medal.anchor.set(0, 0)
      medal.position.set(0, entry.position === 1 ? (ROW_H - medalTex.height * medalScale) / 2 - 3 : 0)
      row.addChild(medal)
    }

    // --- Ранг (текст для позиций 4+ и для self-row) ---
    // Figma: fontSize=40, fill=#03213d (обычная) / #044741 (self)
    if (entry.position > 3 || isSelf) {
      const rankText = this.createText(`# ${entry.position}`, {
        fontSize: isSelf ? 35 : 40, fill: isSelf ? 0x044741 : 0x03213d,
      })
      rankText.anchor.set(0, 0.5)
      rankText.position.set(16, cy)
      row.addChild(rankText)
    }

    // --- Аватар (цветной кружок-заглушка): Figma x=161, y=26, w=54 ---
    const avatarColor = AVATAR_COLORS[entry.position % AVATAR_COLORS.length]
    const avatar = new Graphics()
    avatar.circle(0, 0, 27)
    avatar.fill({ color: avatarColor })
    avatar.x = 188 // 161 + 27
    avatar.y = 53  // 26 + 27
    row.addChild(avatar)

    // --- Имя: Figma x=226, center y≈57, size=34, color=#e5f3eb ---
    const nameText = this.createText(entry.displayName, {
      fontSize: 34, fill: 0xe5f3eb,
    })
    nameText.anchor.set(0, 0.5)
    nameText.position.set(226, 57)
    row.addChild(nameText)

    // --- Вес: Figma center x≈620, center y≈51, size=33.84, fill=#fcdf50, stroke=#234862 w=2
    const weightStr = entry.weight >= 1000
      ? `${Math.round(entry.weight / 100) / 10}т`
      : `${Math.round(entry.weight)}гр`
    const weightText = this.createText(weightStr, {
      fontSize: 34, fill: 0xfcdf50,
      stroke: { color: 0x234862, width: 2 },
      dropShadow: { color: 0x234862, angle: Math.PI / 2, distance: 3, blur: 1 },
    })
    weightText.anchor.set(0.5, 0.5)
    weightText.position.set(620, 51)
    row.addChild(weightText)

    // --- Кнопка "Напасть" ---
    const canRaid = !entry.isSelf && !entry.isHidden && !entry.isShielded && !entry.hasCooldown
    if (canRaid) {
      this.addAttackButton(row, entry)
    } else if (entry.isHidden) {
      const badge = this.createText('🏠 Укрытие', { fontSize: 26, fill: 0x8ba4c0 })
      badge.anchor.set(0.5, 0.5)
      badge.position.set(808, cy)
      row.addChild(badge)
    } else if (entry.isShielded) {
      const badge = this.createText('🛡 Щит', { fontSize: 26, fill: 0x8ba4c0 })
      badge.anchor.set(0.5, 0.5)
      badge.position.set(808, cy)
      row.addChild(badge)
    }

    return row
  }

  /** Кнопка "Напасть" внутри строки: Figma x=680, y=16, w=255, h=76 */
  private addAttackButton(row: Container, entry: LeaderboardEntry): void {
    const btn = new Container()
    btn.eventMode = 'static'
    btn.cursor = 'pointer'

    // Фон кнопки
    btn.addChild(this.spr(this.t('attack_button.png'), 680, 16, 255))

    // "Напасть": Figma color=#f4d1ff, shadow=#6f2886, size=30
    const label = this.createText('Напасть', {
      fontSize: 30, fill: 0xf4d1ff,
      dropShadow: { color: 0x6f2886, angle: Math.PI / 2, distance: 3, blur: 1 },
    })
    label.anchor.set(0.5, 0.5)
    label.position.set(777, 46)
    btn.addChild(label)

    // Иконка билета: Figma x=161 (относительно кнопки), y=5, w=41
    const ticketTex = this.textures!['/main-menu/ticket.png'] as Texture
    btn.addChild(this.spr(ticketTex, 841, 18, 41))

    // Стоимость: Figma color=#fffa7e, shadow=#442811, size=30
    const cost = this.createText(`${entry.raidCost}`, {
      fontSize: 30, fill: 0xfffa7e,
      dropShadow: { color: 0x442811, angle: Math.PI / 2, distance: 3, blur: 1 },
    })
    cost.anchor.set(0.5, 0.5)
    cost.position.set(883, 44) // 680 + 203, 16 + 28 (Figma center)
    btn.addChild(cost)

    this.makePressable(btn, () => this.startRaid(entry.profileId))
    row.addChild(btn)
  }

  /** Эффект нажатия: уменьшение до 97%, действие при отпускании */
  private makePressable(btn: Container, action: () => void): void {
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
      action()
    })
    btn.on('pointerupoutside', () => {
      pressed = false
      btn.scale.set(1)
    })
  }

  /** Проверить видимость своей строки и показать/скрыть pinned-копию */
  private updateSelfRowVisibility(): void {
    if (!this.scrollList || !this.selfRowPinned || !this.selfRowInList) return

    // Позиция своей строки в видимой области списка
    const visibleY = this.selfRowListY + this.scrollList.scrollOffset
    const visible = visibleY >= 0 && visibleY + ROW_H <= this.scrollList.listHeight

    this.selfRowPinned.visible = !visible
  }

  // =========================================================================
  // Действия
  // =========================================================================

  private async startRaid(targetId: string): Promise<void> {
    isLoading.value = true
    try {
      const result = await metaClient.startRaid(targetId)
      await DuelClient.connect(result.duelId, result.joinToken)
      hideOverlay()
      pushScreen('hunt-search')
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      showToast(msg)
    } finally {
      isLoading.value = false
    }
  }
}
