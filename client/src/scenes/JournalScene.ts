// Сцена журнала боёв — история событий с возможностью реванша
import { Container } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { ScrollableList } from '../ui/ScrollableList'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { popScreen, pushScreen, isLoading, navigateTo } from '../state/GameState'
import { metaClient } from '../api/metaClient'
import * as DuelClient from '../services/DuelClient'
import type { JournalEntry } from '@surprise-arena/shared'
import { JournalEntryType } from '@surprise-arena/shared'

/** Иконка типа записи журнала */
function getEntryIcon(entryType: string): string {
  switch (entryType) {
    case JournalEntryType.BattleResult: return '⚔'
    case JournalEntryType.HourlyPrize: return '🎁'
    case JournalEntryType.LeaderboardDropout: return '📉'
    case JournalEntryType.System: return '📢'
    default: return '📋'
  }
}

/** Форматирование даты в короткий вид */
function formatDate(isoDate: string): string {
  const d = new Date(isoDate)
  const hours = d.getHours().toString().padStart(2, '0')
  const minutes = d.getMinutes().toString().padStart(2, '0')
  const day = d.getDate().toString().padStart(2, '0')
  const month = (d.getMonth() + 1).toString().padStart(2, '0')
  return `${day}.${month} ${hours}:${minutes}`
}

export class JournalScene extends BaseScene {
  private scrollList: ScrollableList | null = null
  private unsubscribes: (() => void)[] = []

  onEnter(): void {
    this.removeChildren()
    this.unsubscribes = []

    // Заголовок
    const title = new Label('Журнал боёв', {
      fontSize: Fonts.size.xl,
      color: Colors.cyan,
      align: 'center',
    })
    title.x = (this.screenWidth - title.width) / 2
    title.y = Spacing.safeTop
    this.addChild(title)

    // Кнопка «Назад»
    const backBtn = new Button('Назад', {
      width: 256,
      height: Spacing.buttonHeight,
      color: Colors.btnDisabled,
    })
    backBtn.x = Spacing.md
    backBtn.y = Spacing.safeTop
    backBtn.onPress(() => { if (!popScreen()) navigateTo('main') })
    this.addChild(backBtn)

    // Список
    const listY = Spacing.safeTop + Spacing.xl + Spacing.lg
    const listHeight = this.screenHeight - listY - Spacing.safeBottom
    this.scrollList = new ScrollableList(this.screenWidth - Spacing.md * 2, listHeight)
    this.scrollList.x = Spacing.md
    this.scrollList.y = listY
    this.addChild(this.scrollList)

    // Загрузка данных
    this._loadData()
  }

  /** Загрузка журнала и пометка прочитанных */
  private async _loadData(): Promise<void> {
    isLoading.value = true
    try {
      const entries = await metaClient.getJournal()
      this._renderEntries(entries)

      // Помечаем непрочитанные как прочитанные
      const unreadIds = entries.filter(e => !e.isRead).map(e => e.id)
      if (unreadIds.length > 0) {
        await metaClient.markRead(unreadIds)
      }
    } catch (err) {
      console.error('[JournalScene] Ошибка загрузки журнала:', err)
    } finally {
      isLoading.value = false
    }
  }

  /** Отрисовка записей журнала */
  private _renderEntries(entries: JournalEntry[]): void {
    if (!this.scrollList) return
    this.scrollList.clear()

    const rowWidth = this.screenWidth - Spacing.md * 2
    const rowHeight = 164

    for (const entry of entries) {
      const row = new Container()

      // Фон — непрочитанные выделяются другим цветом
      const bgColor = entry.isRead ? Colors.bgPanel : Colors.bgCard
      const bg = new Panel(rowWidth, rowHeight, { color: bgColor })
      row.addChild(bg)

      // Иконка типа
      const icon = new Label(getEntryIcon(entry.entryType), {
        fontSize: Fonts.size.lg,
      })
      icon.x = Spacing.sm
      icon.y = (rowHeight - Fonts.size.lg) / 2
      row.addChild(icon)

      // Имя противника или описание события
      const description = entry.opponentName ?? entry.entryType
      const nameLabel = new Label(description, {
        fontSize: Fonts.size.md,
        color: Colors.textWhite,
      })
      nameLabel.x = 103
      nameLabel.y = Spacing.sm
      row.addChild(nameLabel)

      // Дельта массы
      if (entry.weightDelta !== undefined && entry.weightDelta !== 0) {
        const sign = entry.weightDelta > 0 ? '+' : ''
        const deltaColor = entry.weightDelta > 0 ? Colors.green : Colors.red
        const deltaLabel = new Label(`${sign}${entry.weightDelta}г`, {
          fontSize: Fonts.size.sm,
          color: deltaColor,
        })
        deltaLabel.x = 103
        deltaLabel.y = rowHeight - Fonts.size.sm - Spacing.sm
        row.addChild(deltaLabel)
      }

      // Дата и время
      const dateLabel = new Label(formatDate(entry.createdAt), {
        fontSize: Fonts.size.xs,
        color: Colors.textMuted,
      })
      dateLabel.x = rowWidth - 256
      dateLabel.y = Spacing.sm
      row.addChild(dateLabel)

      // Кнопка «Реванш» — если доступен
      if (entry.canRevenge) {
        const revengeBtn = new Button('Реванш', {
          width: 231,
          height: 82,
          color: Colors.btnDanger,
          fontSize: Fonts.size.sm,
        })
        revengeBtn.x = rowWidth - 231 - Spacing.sm
        revengeBtn.y = rowHeight - 82 - Spacing.sm
        revengeBtn.onPress(() => this._startRevenge(entry.id))
        row.addChild(revengeBtn)
      }

      this.scrollList.addItem(row)
    }
  }

  /** Запуск реванша */
  private async _startRevenge(logEntryId: string): Promise<void> {
    isLoading.value = true
    try {
      const result = await metaClient.startRevenge(logEntryId)
      await DuelClient.connect(result.duelId, result.joinToken)
      pushScreen('hunt-search')
    } catch (err) {
      console.error('[JournalScene] Ошибка запуска реванша:', err)
    } finally {
      isLoading.value = false
    }
  }

  onExit(): void {
    for (const unsub of this.unsubscribes) unsub()
    this.unsubscribes = []
  }
}
