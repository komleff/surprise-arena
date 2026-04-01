// Экран авторизации — вход через платформу или гостевой режим

import { Container, Graphics } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Label } from '../ui/Label'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { platformManager } from '../platform'
import { metaClient, authToken as metaAuthToken } from '../api/metaClient'
import { profileData, isLoading, navigateTo, authToken, isAuthenticated } from '../state/GameState'

export class AuthScene extends BaseScene {
  // Контейнер для центрирования всех элементов
  private content!: Container
  // UI элементы
  private titleLabel!: Label
  private subtitleLabel!: Label
  private eggGraphic!: Graphics
  private loginButton!: Button
  private guestButton!: Button
  private loadingLabel!: Label
  private errorLabel!: Label

  override onEnter(): void {
    this.buildLayout()
    this.layoutElements()
  }

  override onExit(): void {
    // Ничего не делаем — SceneManager скрывает сцену
  }

  override resize(w: number, h: number): void {
    super.resize(w, h)
    if (this.content) {
      this.layoutElements()
    }
  }

  /** Построить дерево UI-элементов */
  private buildLayout(): void {
    // Очищаем предыдущий контент (если onEnter вызывается повторно)
    this.removeChildren()

    this.content = new Container()
    this.addChild(this.content)

    // Заголовок
    this.titleLabel = new Label('Арена Сюрпризов', {
      fontSize: Fonts.size.title,
      color: Colors.cyan,
      align: 'center',
    })
    this.content.addChild(this.titleLabel)

    // Подзаголовок
    this.subtitleLabel = new Label('Битва Яиц-Сюрпризов', {
      fontSize: Fonts.size.lg,
      color: Colors.textWhite,
      align: 'center',
    })
    this.content.addChild(this.subtitleLabel)

    // Яйцо — рисуем эллипс
    this.eggGraphic = new Graphics()
    this.drawEgg()
    this.content.addChild(this.eggGraphic)

    // Кнопка входа через платформу
    this.loginButton = new Button('Войти', {
      width: 615,
      height: Spacing.buttonHeight,
      color: Colors.btnPrimary,
      fontSize: Fonts.size.lg,
    })
    this.loginButton.onPress(() => this.handlePlatformLogin())
    this.content.addChild(this.loginButton)

    // Кнопка гостевого входа (видна только в standalone)
    this.guestButton = new Button('Гостевой вход', {
      width: 615,
      height: Spacing.buttonHeight,
      color: Colors.bgCard,
      fontSize: Fonts.size.md,
    })
    this.guestButton.onPress(() => this.handleGuestLogin())
    this.guestButton.visible = platformManager.isStandalone()
    this.content.addChild(this.guestButton)

    // Индикатор загрузки
    this.loadingLabel = new Label('Загрузка...', {
      fontSize: Fonts.size.md,
      color: Colors.textGray,
      align: 'center',
    })
    this.loadingLabel.visible = false
    this.content.addChild(this.loadingLabel)

    // Сообщение об ошибке
    this.errorLabel = new Label('', {
      fontSize: Fonts.size.sm,
      color: Colors.red,
      align: 'center',
      wordWrap: true,
      maxWidth: 769,
    })
    this.errorLabel.visible = false
    this.content.addChild(this.errorLabel)
  }

  /** Нарисовать яйцо (эллипс) */
  private drawEgg(): void {
    this.eggGraphic.clear()
    this.eggGraphic.ellipse(0, 0, 128, 167)
    this.eggGraphic.fill({ color: Colors.textWhite, alpha: 0.9 })
    // Блик
    this.eggGraphic.ellipse(-38, -51, 31, 46)
    this.eggGraphic.fill({ color: Colors.cyan, alpha: 0.3 })
  }

  /** Расположить элементы по центру экрана */
  private layoutElements(): void {
    const cx = this.screenWidth / 2
    const cy = this.screenHeight / 2

    // Заголовок
    this.titleLabel.x = cx - this.titleLabel.width / 2
    this.titleLabel.y = cy - 564

    // Подзаголовок
    this.subtitleLabel.x = cx - this.subtitleLabel.width / 2
    this.subtitleLabel.y = this.titleLabel.y + 141

    // Яйцо
    this.eggGraphic.x = cx
    this.eggGraphic.y = cy - 154

    // Кнопка входа
    this.loginButton.x = cx - 308
    this.loginButton.y = cy + 103

    // Кнопка гостевого входа
    this.guestButton.x = cx - 308
    this.guestButton.y = cy + 256

    // Индикатор загрузки
    this.loadingLabel.x = cx - this.loadingLabel.width / 2
    this.loadingLabel.y = cy + 436

    // Ошибка
    this.errorLabel.x = cx - 385
    this.errorLabel.y = cy + 513
  }

  /** Показать/скрыть состояние загрузки */
  private setLoading(value: boolean): void {
    isLoading.value = value
    this.loadingLabel.visible = value
    this.loginButton.setDisabled(value)
    this.guestButton.setDisabled(value)
  }

  /** Показать ошибку */
  private showError(message: string): void {
    this.errorLabel.setText(message)
    this.errorLabel.visible = true
    // Перецентрировать
    this.errorLabel.x = this.screenWidth / 2 - 385
  }

  /** Скрыть ошибку */
  private hideError(): void {
    this.errorLabel.visible = false
  }

  /** Вход через платформу */
  private async handlePlatformLogin(): Promise<void> {
    this.hideError()
    this.setLoading(true)

    try {
      const adapter = platformManager.getAdapter()
      const credentials = await adapter.getCredentials()

      const result = await metaClient.platformLogin(
        credentials.platformType,
        credentials.platformData,
        credentials.nickname,
      )

      await this.completeLogin(result.token, result.profile)
    } catch (err) {
      console.error('[AuthScene] Ошибка платформенного входа:', err)
      this.showError(err instanceof Error ? err.message : 'Ошибка авторизации')
      this.setLoading(false)
    }
  }

  /** Гостевой вход */
  private async handleGuestLogin(): Promise<void> {
    this.hideError()
    this.setLoading(true)

    try {
      const result = await metaClient.guestLogin()
      await this.completeLogin(result.token, result.profile)
    } catch (err) {
      console.error('[AuthScene] Ошибка гостевого входа:', err)
      this.showError(err instanceof Error ? err.message : 'Ошибка авторизации')
      this.setLoading(false)
    }
  }

  /** Завершить процесс входа — сохранить токен, загрузить bootstrap, перейти на главный экран */
  private async completeLogin(
    token: string,
    _shortProfile: { id: string; displayName: string },
  ): Promise<void> {
    // Сохраняем токен
    localStorage.setItem('sa_token', token)
    authToken.value = token
    metaAuthToken.value = token
    isAuthenticated.value = true

    // Загружаем полный bootstrap (auth-ответ содержит только короткий профиль)
    const data = await metaClient.bootstrap()
    profileData.value = data

    this.setLoading(false)

    // Переходим на главный экран
    navigateTo('main')
  }

  override dispose(): void {
    super.dispose()
  }
}
