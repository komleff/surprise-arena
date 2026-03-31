// Таблица лидеров — fullscreen оверлей с размытием фона
// Хедер с заголовком → подпись → заголовки колонок → список строк → своя позиция внизу

import { Container, Graphics, Text, TextStyle } from 'pixi.js'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { ScrollableList } from '../ui/ScrollableList'
import { Colors, Fonts, Spacing, DESIGN_WIDTH, DESIGN_HEIGHT } from '../ui/Theme'
import { profileData, pushScreen, isLoading, hideOverlay } from '../state/GameState'
import { metaClient } from '../api/metaClient'
import * as DuelClient from '../services/DuelClient'
import type { LeaderboardEntry } from '@surprise-arena/shared'

// Медальные эмодзи для топ-3
const MEDALS = ['🥇', '🥈', '🥉']
// Цвета аватар-заглушек
const AVATAR_COLORS = [0xf59e0b, 0x8b5cf6, 0x22c55e, 0xef4444, 0x3b82f6, 0xec4899]

const PADDING = Spacing.md
const ROW_W = DESIGN_WIDTH - PADDING * 2
const ROW_H = 118

export class LeaderboardOverlay extends Container {
  private scrollList: ScrollableList | null = null
  private selfRow: Container | null = null

  constructor() {
    super()
    this.visible = false
  }

  /** Показать оверлей и загрузить данные */
  show(): void {
    this.removeChildren()
    this.visible = true
    this.build()
    this.loadData()
  }

  /** Скрыть оверлей */
  hide(): void {
    this.visible = false
    this.scrollList = null
    this.selfRow = null
    this.removeChildren()
  }

  private build(): void {
    const cx = DESIGN_WIDTH / 2
    const screenH = DESIGN_HEIGHT

    // --- Полупрозрачный фон (поверх размытия) ---
    const bg = new Graphics()
    bg.rect(0, 0, DESIGN_WIDTH, screenH)
    bg.fill({ color: Colors.bgDark, alpha: 0.85 })
    bg.eventMode = 'static' // Перехватываем нажатия, чтобы не проходили к сцене
    this.addChild(bg)

    // ===================== ХЕДЕР =====================
    // Кнопка «Назад» (маленькая, слева)
    const backBtn = new Button('Назад', {
      width: 170,
      height: 72,
      color: 0x374151,
      fontSize: Fonts.size.xs,
    })
    backBtn.x = PADDING
    backBtn.y = Spacing.safeTop - 26
    backBtn.onPress(() => hideOverlay())
    this.addChild(backBtn)

    // Заголовок "ТАБЛИЦА ЛИДЕРОВ"
    const title = new Label('ТАБЛИЦА ЛИДЕРОВ', {
      fontSize: Fonts.size.lg,
      color: Colors.yellow,
      align: 'center',
    })
    title.x = cx - title.width / 2
    title.y = Spacing.safeTop - 20
    this.addChild(title)

    // Осколки (справа)
    const shardsBalance = profileData.value?.shards.balance ?? 0
    const shardsLabel = new Label(`💎 ${shardsBalance}`, {
      fontSize: Fonts.size.sm,
      color: Colors.purple,
    })
    shardsLabel.x = DESIGN_WIDTH - PADDING - shardsLabel.width
    shardsLabel.y = Spacing.safeTop - 20
    this.addChild(shardsLabel)

    let y = Spacing.safeTop + 56

    // Подпись
    const subtitle = new Label('Чем выше цель, тем дороже рейд!', {
      fontSize: Fonts.size.xs,
      color: Colors.textGray,
      align: 'center',
    })
    subtitle.x = cx - subtitle.width / 2
    subtitle.y = y
    this.addChild(subtitle)
    y += 51

    // ===================== ЗАГОЛОВКИ КОЛОНОК =====================
    const headerRow = new Container()
    headerRow.y = y
    this.addChild(headerRow)

    const colHeaders = [
      { text: 'Ранг', x: PADDING + 10 },
      { text: 'Ник', x: PADDING + 180 },
      { text: 'Вес', x: ROW_W - 300 },
      { text: 'Стоимость рейда', x: ROW_W - 100 },
    ]
    for (const col of colHeaders) {
      const lbl = new Label(col.text, {
        fontSize: Fonts.size.xs - 4,
        color: Colors.textMuted,
      })
      lbl.x = col.x
      headerRow.addChild(lbl)
    }

    // Разделитель
    const divider = new Graphics()
    divider.rect(PADDING, 0, ROW_W, 2)
    divider.fill({ color: Colors.textMuted, alpha: 0.3 })
    divider.y = y + 36
    this.addChild(divider)
    y += 46

    // ===================== СПИСОК =====================
    const selfRowHeight = ROW_H + 20
    const listHeight = screenH - y - selfRowHeight - Spacing.sm
    this.scrollList = new ScrollableList(ROW_W, listHeight)
    this.scrollList.x = PADDING
    this.scrollList.y = y
    this.addChild(this.scrollList)

    // ===================== СВОЯ ПОЗИЦИЯ (фиксировано внизу) =====================
    this.selfRow = new Container()
    this.selfRow.y = screenH - selfRowHeight
    this.selfRow.x = PADDING
    this.selfRow.visible = false
    this.addChild(this.selfRow)
  }

  // =========================================================================
  // Загрузка и рендер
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

    const myId = profileData.value?.profile.id

    for (const entry of entries) {
      if (entry.isSelf) {
        this.renderSelfRow(entry)
        continue
      }

      const row = this.buildRow(entry, false)
      this.scrollList.addItem(row)
    }

    if (this.selfRow && !this.selfRow.visible && myId) {
      const self = entries.find(e => e.profileId === myId)
      if (self) this.renderSelfRow(self)
    }
  }

  /** Отрисовать строку рейтинга */
  private buildRow(entry: LeaderboardEntry, isSelf: boolean): Container {
    const row = new Container()

    // Фон строки
    const bgColor = isSelf ? Colors.green : Colors.bgPanel
    const bgAlpha = isSelf ? 0.35 : 1
    const rowBg = new Panel(ROW_W, ROW_H, {
      color: bgColor,
      alpha: bgAlpha,
      radius: 15,
    })
    row.addChild(rowBg)

    const cy = ROW_H / 2

    // --- Ранг ---
    const isTop3 = entry.position <= 3
    if (isTop3) {
      const medal = new Text({
        text: MEDALS[entry.position - 1],
        style: new TextStyle({
          fontFamily: Fonts.main,
          fontSize: Fonts.size.lg,
        }),
      })
      medal.anchor.set(0.5)
      medal.x = 46
      medal.y = cy
      row.addChild(medal)
    } else {
      const posText = new Label(`# ${entry.position}`, {
        fontSize: Fonts.size.sm,
        color: Colors.textGray,
      })
      posText.x = 15
      posText.y = cy - Fonts.size.sm / 2
      row.addChild(posText)
    }

    // --- Аватар (цветной кружок) ---
    const avatarColor = AVATAR_COLORS[entry.position % AVATAR_COLORS.length]
    const avatar = new Graphics()
    avatar.circle(0, 0, 31)
    avatar.fill({ color: avatarColor })
    avatar.x = 113
    avatar.y = cy
    row.addChild(avatar)

    // --- Ник ---
    const nameLabel = new Label(entry.displayName, {
      fontSize: Fonts.size.sm,
      color: isSelf ? Colors.bgDark : Colors.textWhite,
    })
    nameLabel.x = 159
    nameLabel.y = cy - Fonts.size.sm / 2
    row.addChild(nameLabel)

    // --- Вес ---
    const weightStr = entry.weight >= 1000
      ? `${Math.round(entry.weight / 100) / 10}т`
      : `${Math.round(entry.weight)}г`
    const weightLabel = new Label(weightStr, {
      fontSize: Fonts.size.sm,
      color: isSelf ? Colors.bgDark : Colors.cyan,
    })
    weightLabel.x = ROW_W - 380
    weightLabel.y = cy - Fonts.size.sm / 2
    row.addChild(weightLabel)

    // --- Кнопка "Напасть 🎟X" ---
    const canRaid = !entry.isSelf && !entry.isHidden && !entry.isShielded && !entry.hasCooldown
    if (canRaid) {
      const raidBtn = new Button(`Напасть 🎟${entry.raidCost}`, {
        width: 231,
        height: 72,
        color: Colors.cyan,
        fontSize: Fonts.size.xs,
      })
      raidBtn.x = ROW_W - 231 - Spacing.sm
      raidBtn.y = cy - 36
      raidBtn.onPress(() => this.startRaid(entry.profileId))
      row.addChild(raidBtn)
    } else if (entry.isHidden) {
      const badge = new Label('🏠 Укрытие', {
        fontSize: Fonts.size.xs,
        color: Colors.textMuted,
      })
      badge.x = ROW_W - 210
      badge.y = cy - Fonts.size.xs / 2
      row.addChild(badge)
    } else if (entry.isShielded) {
      const badge = new Label('🛡 Щит', {
        fontSize: Fonts.size.xs,
        color: Colors.textMuted,
      })
      badge.x = ROW_W - 160
      badge.y = cy - Fonts.size.xs / 2
      row.addChild(badge)
    }

    return row
  }

  /** Отрисовать фиксированную строку игрока внизу */
  private renderSelfRow(entry: LeaderboardEntry): void {
    if (!this.selfRow) return
    this.selfRow.removeChildren()

    const row = this.buildRow({ ...entry, isSelf: true }, true)
    this.selfRow.addChild(row)
    this.selfRow.visible = true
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
      console.error('[LeaderboardOverlay] Ошибка рейда:', err)
    } finally {
      isLoading.value = false
    }
  }
}
