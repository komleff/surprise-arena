// Экран результата боя — победа, поражение, разбивание, побег
import { BaseScene } from './BaseScene'
import { Container } from 'pixi.js'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { navigateTo, profileData } from '../state/GameState'
import * as DuelClient from '../services/DuelClient'
import { BattleOutcome } from '@surprise-arena/shared'
import { Rarity } from '@surprise-arena/shared'
import { getFigurineName, RARITY_EMOJI, RARITY_COLORS } from '../utils/figurines'
import { metaClient } from '../api/metaClient'

/** Ширина контента (с отступами от краёв) */
const CONTENT_WIDTH = 872

/** Исходы, считающиеся победой для нападающего */
const ATTACKER_WIN_OUTCOMES = new Set([
  BattleOutcome.AttackerWin,
  BattleOutcome.DefenderLose,
  BattleOutcome.DefenderBreak,
  BattleOutcome.DefendLose,
])
/** Исходы, считающиеся победой для защитника */
const DEFENDER_WIN_OUTCOMES = new Set([
  BattleOutcome.DefenderWin,
  BattleOutcome.AttackerLose,
  BattleOutcome.AttackerBreak,
  BattleOutcome.DefendHold,
  BattleOutcome.FleeIntercept,
])
const BREAK_OUTCOMES = new Set([
  BattleOutcome.AttackerBreak,
  BattleOutcome.DefenderBreak,
])
const FLEE_OUTCOMES = new Set([
  BattleOutcome.FleeSuccess,
  BattleOutcome.FleeIntercept,
])

export class BattleResultScene extends BaseScene {
  /** Отписки от сигналов */
  private unsubs: (() => void)[] = []

  override onEnter(): void {
    this.removeChildren()
    this.unsubs = []

    const cx = this.screenWidth / 2
    const result = DuelClient.duelResult.value
    if (!result) {
      // Нет результата — показываем ошибку и кнопку возврата
      this.showError(cx)
      return
    }

    // Определяем, кто мы — нападающий или защищающийся
    const myId = profileData.value?.profile?.id
    const isAttacker = result.attacker.id === myId
    const me = isAttacker ? result.attacker : result.defender
    const opponent = isAttacker ? result.defender : result.attacker

    // Определяем тип результата для текущего игрока
    const { title, titleColor } = this.getOutcomeDisplay(result.outcomeType, isAttacker)

    let yPos = Spacing.safeTop + Spacing.lg

    // --- Заголовок результата ---
    const titleLabel = new Label(title, {
      fontSize: Fonts.size.title,
      color: titleColor,
      align: 'center',
    })
    titleLabel.x = cx - CONTENT_WIDTH / 2
    titleLabel.y = yPos
    this.addChild(titleLabel)
    yPos += 154

    // --- Панель игрока ---
    const myPanel = this.createPlayerPanel('Вы', me.displayName, me.weight, me.weightDelta)
    myPanel.x = cx - CONTENT_WIDTH / 2
    myPanel.y = yPos
    this.addChild(myPanel)
    yPos += 282

    // --- Панель противника ---
    const opPanel = this.createPlayerPanel('Противник', opponent.displayName, opponent.weight, opponent.weightDelta)
    opPanel.x = cx - CONTENT_WIDTH / 2
    opPanel.y = yPos
    this.addChild(opPanel)
    yPos += 282

    // --- Дроп фигурки (если есть) ---
    if (result.figurine) {
      const figurinePanel = this.createFigurinePanel(result.figurine)
      figurinePanel.x = cx - CONTENT_WIDTH / 2
      figurinePanel.y = yPos
      this.addChild(figurinePanel)
      yPos += 282
    }

    // --- Кнопка «На главную» ---
    const homeBtn = new Button('На главную', {
      width: CONTENT_WIDTH,
      height: Spacing.buttonHeight,
      color: Colors.btnPrimary,
      fontSize: Fonts.size.lg,
    })
    homeBtn.x = cx - CONTENT_WIDTH / 2
    homeBtn.y = Math.max(yPos + Spacing.lg, this.screenHeight - Spacing.safeBottom - Spacing.buttonHeight - Spacing.xl)
    homeBtn.onPress(async () => {
      DuelClient.disconnect()
      // Обновляем профиль с сервера
      try {
        const data = await metaClient.bootstrap()
        profileData.value = data
      } catch {
        // Не блокируем навигацию при ошибке — данные обновятся позже
      }
      navigateTo('main')
    })
    this.addChild(homeBtn)
  }

  override onExit(): void {
    this.unsubs.forEach(fn => fn())
    this.unsubs = []
  }

  /** Создать панель участника боя */
  private createPlayerPanel(
    role: string,
    name: string,
    weight: number,
    weightDelta: number,
  ): Container {
    const panel = new Panel(CONTENT_WIDTH, 246, { color: Colors.bgCard })

    // Роль (Вы / Противник)
    const roleLabel = new Label(role, {
      fontSize: Fonts.size.sm,
      color: Colors.textGray,
    })
    roleLabel.x = Spacing.md
    roleLabel.y = Spacing.sm
    panel.addChild(roleLabel)

    // Имя
    const nameLabel = new Label(name, {
      fontSize: Fonts.size.lg,
      color: Colors.textWhite,
    })
    nameLabel.x = Spacing.md
    nameLabel.y = Spacing.sm + 62
    panel.addChild(nameLabel)

    // Изменение массы
    const deltaSign = weightDelta >= 0 ? '+' : ''
    const deltaColor = weightDelta >= 0 ? Colors.green : Colors.red
    const deltaText = `${weight}г (${deltaSign}${weightDelta}г)`

    const weightLabel = new Label(deltaText, {
      fontSize: Fonts.size.md,
      color: deltaColor,
    })
    weightLabel.x = Spacing.md
    weightLabel.y = Spacing.sm + 133
    panel.addChild(weightLabel)

    return panel
  }

  /** Создать панель выпавшей фигурки */
  private createFigurinePanel(figurine: { figurineId: string; rarity: string }): Container {
    const panel = new Panel(CONTENT_WIDTH, 246, { color: Colors.bgPanel })

    // Заголовок
    const header = new Label('Новая фигурка!', {
      fontSize: Fonts.size.sm,
      color: Colors.yellow,
    })
    header.x = Spacing.md
    header.y = Spacing.sm
    panel.addChild(header)

    // Эмодзи редкости + название
    const rarity = figurine.rarity as Rarity
    const emoji = RARITY_EMOJI[rarity] ?? ''
    const figurineName = getFigurineName(figurine.figurineId)

    const nameLabel = new Label(`${emoji} ${figurineName}`, {
      fontSize: Fonts.size.lg,
      color: Colors.textWhite,
    })
    nameLabel.x = Spacing.md
    nameLabel.y = Spacing.sm + 62
    panel.addChild(nameLabel)

    // Подпись редкости
    const rarityColorHex = RARITY_COLORS[rarity]
    // Преобразуем hex-строку (#rrggbb) в число для PixiJS
    const rarityColorNum = rarityColorHex
      ? parseInt(rarityColorHex.replace('#', ''), 16)
      : Colors.textMuted

    const rarityName = this.getRarityName(figurine.rarity)
    const rarityLabel = new Label(rarityName, {
      fontSize: Fonts.size.md,
      color: rarityColorNum,
    })
    rarityLabel.x = Spacing.md
    rarityLabel.y = Spacing.sm + 133
    panel.addChild(rarityLabel)

    return panel
  }

  /** Определить заголовок и цвет по исходу боя */
  private getOutcomeDisplay(
    outcome: BattleOutcome,
    isAttacker: boolean,
  ): { title: string; titleColor: number } {
    // Определяем, победил ли текущий игрок
    const isWin = isAttacker
      ? ATTACKER_WIN_OUTCOMES.has(outcome)
      : DEFENDER_WIN_OUTCOMES.has(outcome)

    const isBreak = BREAK_OUTCOMES.has(outcome)
    const isFlee = FLEE_OUTCOMES.has(outcome)

    // Для побега — отдельный текст
    if (isFlee) {
      if (outcome === BattleOutcome.FleeSuccess) {
        return isAttacker
          ? { title: 'Побег!', titleColor: Colors.yellow }
          : { title: 'Противник сбежал!', titleColor: Colors.yellow }
      }
      // FleeIntercept — побег перехвачен, защитник выиграл
      return isAttacker
        ? { title: 'Поражение!', titleColor: Colors.red }
        : { title: 'Победа!', titleColor: Colors.green }
    }

    // Разбивание
    if (isBreak) {
      const myBreak = (isAttacker && outcome === BattleOutcome.AttackerBreak) ||
        (!isAttacker && outcome === BattleOutcome.DefenderBreak)
      if (myBreak) {
        return { title: 'Разбит!', titleColor: Colors.red }
      }
      return { title: 'Победа!', titleColor: Colors.green }
    }

    // Обычная победа/поражение
    if (isWin) {
      return { title: 'Победа!', titleColor: Colors.green }
    }
    return { title: 'Поражение!', titleColor: Colors.red }
  }

  /** Название редкости на русском */
  private getRarityName(rarity: string): string {
    const map: Record<string, string> = {
      common: 'Обычная',
      uncommon: 'Необычная',
      rare: 'Редкая',
      epic: 'Эпическая',
      legendary: 'Легендарная',
      mythic: 'Мифическая',
    }
    return map[rarity] ?? rarity
  }

  /** Экран ошибки — результат не найден */
  private showError(cx: number): void {
    const errorLabel = new Label('Результат боя не найден', {
      fontSize: Fonts.size.lg,
      color: Colors.red,
      align: 'center',
    })
    errorLabel.x = cx - 385
    errorLabel.y = this.screenHeight / 2 - 103
    this.addChild(errorLabel)

    const homeBtn = new Button('На главную', {
      width: 513,
      height: Spacing.buttonHeight,
      color: Colors.btnPrimary,
    })
    homeBtn.x = cx - 256
    homeBtn.y = this.screenHeight / 2 + 51
    homeBtn.onPress(() => {
      DuelClient.disconnect()
      navigateTo('main')
    })
    this.addChild(homeBtn)
  }
}
