// Экран выбора защищающегося — защита или контратака (таймер 20 сек)
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { ProgressBar } from '../ui/ProgressBar'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { navigateTo, pushScreen, profileData } from '../state/GameState'
import * as DuelClient from '../services/DuelClient'
import { Action, DuelPhase, calcWinChance } from '@surprise-arena/shared'

/** Ширина контента (с отступами от краёв) */
const CONTENT_WIDTH = 872

export class BattleDefenderScene extends BaseScene {
  /** Отписки от сигналов */
  private unsubs: (() => void)[] = []

  /** Элементы UI */
  private timerBar!: ProgressBar
  private timerLabel!: Label
  private opponentNameLabel!: Label
  private opponentWeightLabel!: Label
  private opponentLeagueLabel!: Label
  private attackerActionLabel!: Label
  private winChanceLabel!: Label

  /** Состояние таймера */
  private elapsed = 0
  private totalMs = 0

  override onEnter(): void {
    this.removeChildren()
    this.unsubs = []
    this.elapsed = 0
    this.totalMs = DuelClient.timeoutMs.value || 20_000

    const cx = this.screenWidth / 2

    // --- Заголовок ---
    const title = new Label('Вас атакуют!', {
      fontSize: Fonts.size.xxl,
      color: Colors.orange,
      align: 'center',
    })
    title.x = cx - CONTENT_WIDTH / 2
    title.y = Spacing.safeTop + Spacing.lg
    this.addChild(title)

    // --- Панель противника ---
    const panelWidth = CONTENT_WIDTH
    const panelHeight = 359
    const panel = new Panel(panelWidth, panelHeight, { color: Colors.bgCard })
    panel.x = cx - panelWidth / 2
    panel.y = title.y + 154
    this.addChild(panel)

    // Заголовок панели
    const panelTitle = new Label('Нападающий', {
      fontSize: Fonts.size.sm,
      color: Colors.textGray,
    })
    panelTitle.x = Spacing.md
    panelTitle.y = Spacing.md
    panel.addChild(panelTitle)

    // Имя противника
    this.opponentNameLabel = new Label('—', {
      fontSize: Fonts.size.lg,
      color: Colors.textWhite,
    })
    this.opponentNameLabel.x = Spacing.md
    this.opponentNameLabel.y = Spacing.md + 67
    panel.addChild(this.opponentNameLabel)

    // Масса противника
    this.opponentWeightLabel = new Label('', {
      fontSize: Fonts.size.md,
      color: Colors.cyan,
    })
    this.opponentWeightLabel.x = Spacing.md
    this.opponentWeightLabel.y = Spacing.md + 138
    panel.addChild(this.opponentWeightLabel)

    // Лига противника
    this.opponentLeagueLabel = new Label('', {
      fontSize: Fonts.size.sm,
      color: Colors.textMuted,
    })
    this.opponentLeagueLabel.x = Spacing.md
    this.opponentLeagueLabel.y = Spacing.md + 205
    panel.addChild(this.opponentLeagueLabel)

    // Заполняем данные из сигнала
    this.updateOpponentInfo()

    // Шансы на победу (подсказка)
    this.winChanceLabel = new Label('', {
      fontSize: Fonts.size.md,
      color: Colors.yellow,
      align: 'center',
    })
    this.winChanceLabel.x = cx - CONTENT_WIDTH / 2
    this.winChanceLabel.y = panel.y + panelHeight + Spacing.md
    this.addChild(this.winChanceLabel)
    this.updateWinChance()

    // --- Действие нападающего (если известно) ---
    this.attackerActionLabel = new Label('', {
      fontSize: Fonts.size.md,
      color: Colors.yellow,
      align: 'center',
    })
    this.attackerActionLabel.x = cx - CONTENT_WIDTH / 2
    this.attackerActionLabel.y = panel.y + panelHeight + Spacing.md + Fonts.size.md + Spacing.sm
    this.addChild(this.attackerActionLabel)
    this.updateAttackerAction()

    // --- Таймер ---
    const timerY = panel.y + panelHeight + Spacing.xl + 62

    this.timerLabel = new Label(this.formatTime(this.totalMs), {
      fontSize: Fonts.size.md,
      color: Colors.textGray,
      align: 'center',
    })
    this.timerLabel.x = cx - CONTENT_WIDTH / 2
    this.timerLabel.y = timerY
    this.addChild(this.timerLabel)

    this.timerBar = new ProgressBar(CONTENT_WIDTH, 31, {
      fillColor: Colors.orange,
    })
    this.timerBar.x = cx - CONTENT_WIDTH / 2
    this.timerBar.y = timerY + 72
    this.timerBar.setProgress(1)
    this.addChild(this.timerBar)

    // --- Кнопки ---
    const btnWidth = CONTENT_WIDTH
    const btnY = timerY + 179

    const defendBtn = new Button('Защищаться', {
      width: btnWidth,
      height: Spacing.buttonHeight,
      color: Colors.blue,
      fontSize: Fonts.size.lg,
    })
    defendBtn.x = cx - btnWidth / 2
    defendBtn.y = btnY
    defendBtn.onPress(() => {
      DuelClient.sendDefenderChoice(Action.Defend)
    })
    this.addChild(defendBtn)

    const counterAttackBtn = new Button('Контратаковать', {
      width: btnWidth,
      height: Spacing.buttonHeight,
      color: Colors.btnDanger,
      fontSize: Fonts.size.lg,
    })
    counterAttackBtn.x = cx - btnWidth / 2
    counterAttackBtn.y = btnY + Spacing.buttonHeight + Spacing.md
    counterAttackBtn.onPress(() => {
      DuelClient.sendDefenderChoice(Action.Attack)
    })
    this.addChild(counterAttackBtn)

    // --- Подписки на сигналы ---

    // Обновление информации о противнике
    this.unsubs.push(
      DuelClient.targetInfo.subscribe(() => this.updateOpponentInfo()),
    )

    // Обновление действия нападающего и пересчёт шансов
    this.unsubs.push(
      DuelClient.attackerAction.subscribe(() => {
        this.updateAttackerAction()
        this.updateWinChance()
      }),
    )

    // Переход при смене фазы (Resolving / Resolved)
    this.unsubs.push(
      DuelClient.duelPhase.subscribe(() => {
        const phase = DuelClient.duelPhase.value
        if (phase === DuelPhase.Resolving || phase === DuelPhase.Resolved) {
          pushScreen('battle-wait')
        }
      }),
    )

    // Переход при получении результата
    this.unsubs.push(
      DuelClient.duelResult.subscribe(() => {
        if (DuelClient.duelResult.value) {
          navigateTo('battle-result')
        }
      }),
    )

    // Обновление таймаута при получении нового значения
    this.unsubs.push(
      DuelClient.timeoutMs.subscribe(() => {
        if (DuelClient.timeoutMs.value > 0) {
          this.totalMs = DuelClient.timeoutMs.value
          this.elapsed = 0
        }
      }),
    )
  }

  override onExit(): void {
    this.unsubs.forEach(fn => fn())
    this.unsubs = []
  }

  override update(dt: number): void {
    if (this.totalMs <= 0) return

    this.elapsed += dt * 1000
    const remaining = Math.max(0, this.totalMs - this.elapsed)
    const progress = remaining / this.totalMs

    this.timerBar.setProgress(progress)
    this.timerLabel.setText(this.formatTime(remaining))
  }

  /** Обновить данные о противнике из сигнала */
  private updateOpponentInfo(): void {
    const info = DuelClient.targetInfo.value
    if (!info) return

    this.opponentNameLabel.setText(info.displayName)
    this.opponentWeightLabel.setText(`${info.weight}г`)

    const leagueText = info.league === 'growth' ? 'Лига роста' : 'Лига сюрпризов'
    this.opponentLeagueLabel.setText(leagueText + (info.isBot ? ' • Бот' : ''))
  }

  /** Пересчитать подсказку шансов на победу (defend vs attack) */
  private updateWinChance(): void {
    const info = DuelClient.targetInfo.value
    const myWeight = profileData.value?.profile?.weight ?? 0
    if (!info || myWeight <= 0 || info.weight <= 0) return

    // Защитник: шанс зависит от выбора действия, показываем для defend (actionShiftAD = -0.30)
    // Считаем шанс нападающего и инвертируем
    const attackerChance = calcWinChance(info.weight, myWeight, -0.30, 0.025, 1.0)
    const defenderChance = 1 - attackerChance
    const pct = Math.round(defenderChance * 100)
    this.winChanceLabel.setText(`Шанс при защите: ${pct}%`)
  }

  /** Обновить отображение действия нападающего */
  private updateAttackerAction(): void {
    const action = DuelClient.attackerAction.value
    if (!action) {
      this.attackerActionLabel.setText('')
      return
    }
    const actionText = action === Action.Attack ? 'Атакует!' : 'Пытается сбежать!'
    this.attackerActionLabel.setText(`Противник: ${actionText}`)
  }

  /** Форматирование оставшегося времени */
  private formatTime(ms: number): string {
    const sec = Math.ceil(ms / 1000)
    return `${sec} сек`
  }
}
