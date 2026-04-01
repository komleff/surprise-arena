// Сцена профиля — свой или чужой профиль игрока
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { popScreen, pushScreen, profileData, selectedProfileId, isLoading } from '../state/GameState'
import { metaClient } from '../api/metaClient'
import * as DuelClient from '../services/DuelClient'
import { League } from '@surprise-arena/shared'
import type { ProfilePublic } from '@surprise-arena/shared'

/** Название лиги для отображения */
function getLeagueName(league: League): string {
  switch (league) {
    case League.Growth: return 'Рост'
    case League.Surprise: return 'Сюрприз'
    default: return String(league)
  }
}

export class ProfileScene extends BaseScene {
  private unsubscribes: (() => void)[] = []

  onEnter(): void {
    this.removeChildren()
    this.unsubscribes = []

    const targetId = selectedProfileId.value

    if (targetId) {
      // Загружаем чужой профиль
      this._loadOtherProfile(targetId)
    } else {
      // Показываем свой профиль из bootstrap-данных
      this._renderOwnProfile()
    }
  }

  /** Загрузка чужого профиля */
  private async _loadOtherProfile(id: string): Promise<void> {
    isLoading.value = true
    try {
      const profile = await metaClient.getProfile(id)
      this._renderProfile(profile)
    } catch (err) {
      console.error('[ProfileScene] Ошибка загрузки профиля:', err)
      this._renderError()
    } finally {
      isLoading.value = false
    }
  }

  /** Отображение своего профиля — загружаем полные данные с сервера */
  private async _renderOwnProfile(): Promise<void> {
    const data = profileData.value
    if (!data) {
      this._renderError()
      return
    }

    // Загружаем полный профиль (position, figurineCount и т.д.) вместо заглушек
    isLoading.value = true
    try {
      const profile = await metaClient.getProfile(data.profile.id)
      this._renderProfile(profile)
    } catch {
      // Fallback на кэшированные данные при ошибке сети
      this._renderProfile({
        id: data.profile.id,
        displayName: data.profile.displayName,
        weight: data.profile.weight,
        league: data.profile.league,
        position: 0,
        figurineCount: 0,
        uniqueFigurineCount: 0,
        raidCost: 0,
        canRaid: false,
      })
    } finally {
      isLoading.value = false
    }
  }

  /** Отрисовка профиля */
  private _renderProfile(profile: ProfilePublic): void {
    this.removeChildren()

    // Кнопка «Назад»
    const backBtn = new Button('Назад', {
      width: 256,
      height: Spacing.buttonHeight,
      color: Colors.btnDisabled,
    })
    backBtn.x = Spacing.md
    backBtn.y = Spacing.safeTop
    backBtn.onPress(() => {
      selectedProfileId.value = null
      popScreen()
    })
    this.addChild(backBtn)

    // Карточка профиля
    const cardWidth = this.screenWidth - Spacing.md * 2
    const cardX = Spacing.md
    let yPos = Spacing.safeTop + Spacing.xl + Spacing.lg

    const card = new Panel(cardWidth, 718, { color: Colors.bgPanel })
    card.x = cardX
    card.y = yPos
    this.addChild(card)

    // Имя игрока
    const nameLabel = new Label(profile.displayName, {
      fontSize: Fonts.size.xl,
      color: Colors.textWhite,
      align: 'center',
    })
    nameLabel.x = cardX + Spacing.lg
    nameLabel.y = yPos + Spacing.lg
    this.addChild(nameLabel)

    yPos += Spacing.lg + Spacing.xl + Spacing.md

    // Масса
    const weightLabel = new Label(`Масса: ${profile.weight}г`, {
      fontSize: Fonts.size.lg,
      color: Colors.cyan,
    })
    weightLabel.x = cardX + Spacing.lg
    weightLabel.y = yPos
    this.addChild(weightLabel)

    yPos += Spacing.lg + Spacing.md

    // Лига
    const leagueLabel = new Label(`Лига: ${getLeagueName(profile.league)}`, {
      fontSize: Fonts.size.md,
      color: Colors.textGray,
    })
    leagueLabel.x = cardX + Spacing.lg
    leagueLabel.y = yPos
    this.addChild(leagueLabel)

    yPos += Fonts.size.md + Spacing.md

    // Позиция в рейтинге
    if (profile.position > 0) {
      const posLabel = new Label(`Позиция: #${profile.position}`, {
        fontSize: Fonts.size.md,
        color: Colors.yellow,
      })
      posLabel.x = cardX + Spacing.lg
      posLabel.y = yPos
      this.addChild(posLabel)

      yPos += Fonts.size.md + Spacing.md
    }

    // Фигурки
    const figLabel = new Label(
      `Фигурки: ${profile.uniqueFigurineCount} уник. / ${profile.figurineCount} всего`,
      {
        fontSize: Fonts.size.md,
        color: Colors.textGray,
      },
    )
    figLabel.x = cardX + Spacing.lg
    figLabel.y = yPos
    this.addChild(figLabel)

    yPos += Fonts.size.md + Spacing.xl

    // Кнопка «Рейд» — только для чужого профиля с возможностью атаки
    if (profile.canRaid) {
      const raidBtn = new Button(`Рейд (${profile.raidCost} билет.)`, {
        width: cardWidth - Spacing.lg * 2,
        height: Spacing.buttonHeight,
        color: Colors.btnDanger,
      })
      raidBtn.x = cardX + Spacing.lg
      raidBtn.y = yPos
      raidBtn.onPress(() => this._startRaid(profile.id))
      this.addChild(raidBtn)
    }
  }

  /** Отрисовка ошибки загрузки */
  private _renderError(): void {
    this.removeChildren()

    const errLabel = new Label('Не удалось загрузить профиль', {
      fontSize: Fonts.size.md,
      color: Colors.red,
      align: 'center',
    })
    errLabel.x = (this.screenWidth - errLabel.width) / 2
    errLabel.y = this.screenHeight / 2
    this.addChild(errLabel)

    const backBtn = new Button('Назад', {
      width: 256,
      height: Spacing.buttonHeight,
      color: Colors.btnDisabled,
    })
    backBtn.x = Spacing.md
    backBtn.y = Spacing.safeTop
    backBtn.onPress(() => {
      selectedProfileId.value = null
      popScreen()
    })
    this.addChild(backBtn)
  }

  /** Запуск рейда */
  private async _startRaid(targetId: string): Promise<void> {
    isLoading.value = true
    try {
      const result = await metaClient.startRaid(targetId)
      await DuelClient.connect(result.duelId, result.joinToken)
      pushScreen('hunt-search')
    } catch (err) {
      console.error('[ProfileScene] Ошибка запуска рейда:', err)
    } finally {
      isLoading.value = false
    }
  }

  onExit(): void {
    // Сбрасываем выбранный профиль при выходе
    selectedProfileId.value = null
    for (const unsub of this.unsubscribes) unsub()
    this.unsubscribes = []
  }
}
