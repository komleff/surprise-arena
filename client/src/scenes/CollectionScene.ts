// Сцена коллекции — сетка фигурок с редкостями
import { Container } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { ScrollableList } from '../ui/ScrollableList'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { popScreen, navigateTo, isLoading } from '../state/GameState'
import { metaClient } from '../api/metaClient'
import { getFigurineName, RARITY_EMOJI, RARITY_COLORS } from '../utils/figurines'
import type { CollectionItem } from '@surprise-arena/shared'

/** Преобразование CSS-цвета (#rrggbb) в числовой формат */
function hexToNumber(hex: string): number {
  return parseInt(hex.replace('#', ''), 16)
}

export class CollectionScene extends BaseScene {
  private scrollList: ScrollableList | null = null
  private statsLabel: Label | null = null
  private unsubscribes: (() => void)[] = []

  onEnter(): void {
    this.removeChildren()
    this.unsubscribes = []

    // Заголовок
    const title = new Label('Коллекция', {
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

    // Статистика
    this.statsLabel = new Label('Загрузка...', {
      fontSize: Fonts.size.md,
      color: Colors.textGray,
      align: 'center',
    })
    this.statsLabel.x = Spacing.md
    this.statsLabel.y = Spacing.safeTop + Spacing.xl + Spacing.md
    this.addChild(this.statsLabel)

    // Список (сетка через строки по 3 карточки)
    const listY = Spacing.safeTop + Spacing.xl + Spacing.lg + Spacing.xl
    const listHeight = this.screenHeight - listY - Spacing.safeBottom
    this.scrollList = new ScrollableList(this.screenWidth - Spacing.md * 2, listHeight)
    this.scrollList.x = Spacing.md
    this.scrollList.y = listY
    this.addChild(this.scrollList)

    // Загрузка данных
    this._loadData()
  }

  /** Загрузка коллекции с сервера */
  private async _loadData(): Promise<void> {
    isLoading.value = true
    try {
      const data = await metaClient.getCollection()
      const { items, stats } = data

      // Обновляем статистику
      if (this.statsLabel) {
        this.statsLabel.setText(`${stats.unique} / ${stats.total} уникальных`)
      }

      this._renderGrid(items)
    } catch (err) {
      console.error('[CollectionScene] Ошибка загрузки коллекции:', err)
    } finally {
      isLoading.value = false
    }
  }

  /** Отрисовка сетки фигурок (3 колонки) */
  private _renderGrid(items: CollectionItem[]): void {
    if (!this.scrollList) return
    this.scrollList.clear()

    const columns = 3
    const gap = Spacing.sm
    const totalWidth = this.screenWidth - Spacing.md * 2
    const cardWidth = Math.floor((totalWidth - gap * (columns - 1)) / columns)
    const cardHeight = 256

    // Группируем по строкам
    for (let i = 0; i < items.length; i += columns) {
      const rowContainer = new Container()

      for (let col = 0; col < columns && i + col < items.length; col++) {
        const item = items[i + col]
        const card = this._createCard(item, cardWidth, cardHeight)
        card.x = col * (cardWidth + gap)
        rowContainer.addChild(card)
      }

      // Устанавливаем высоту строки для корректной прокрутки
      // ScrollableList использует item.height для расчёта позиции
      const heightProxy = new Container()
      heightProxy.y = cardHeight
      rowContainer.addChild(heightProxy)

      this.scrollList.addItem(rowContainer)
    }
  }

  /** Создание карточки фигурки */
  private _createCard(item: CollectionItem, width: number, height: number): Container {
    const card = new Container()

    // Фон по редкости
    const rarityColor = hexToNumber(RARITY_COLORS[item.rarity] ?? '#9ca3af')
    const bg = new Panel(width, height, {
      color: rarityColor,
      alpha: 0.3,
    })
    card.addChild(bg)

    // Рамка редкости
    const border = new Panel(width, height, {
      color: rarityColor,
      alpha: 0.15,
    })
    card.addChild(border)

    // Эмодзи редкости
    const emoji = new Label(RARITY_EMOJI[item.rarity] ?? '⭐', {
      fontSize: Fonts.size.lg,
    })
    emoji.x = (width - Fonts.size.lg) / 2
    emoji.y = Spacing.sm
    card.addChild(emoji)

    // Название фигурки
    const name = new Label(getFigurineName(item.figurineId), {
      fontSize: Fonts.size.xs,
      color: Colors.textWhite,
      align: 'center',
      wordWrap: true,
      maxWidth: width - Spacing.xs * 2,
    })
    name.x = Spacing.xs
    name.y = height - Fonts.size.xs * 2 - Spacing.md
    card.addChild(name)

    // Значок дубликата
    if (item.isDuplicate) {
      const dupBadge = new Label('×2', {
        fontSize: Fonts.size.xs,
        color: Colors.yellow,
      })
      dupBadge.x = width - 62
      dupBadge.y = Spacing.xs
      card.addChild(dupBadge)
    }

    return card
  }

  onExit(): void {
    for (const unsub of this.unsubscribes) unsub()
    this.unsubscribes = []
  }
}
