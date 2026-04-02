// Главный класс приложения — инициализация PixiJS, сцен, навбара
// Фиксированное соотношение сторон 19.5:9, letterbox при несовпадении
import { Application, Container, BlurFilter } from 'pixi.js'
import { SceneManager } from './scenes/SceneManager'
import { NavBar } from './ui/NavBar'
import { LeaderboardOverlay } from './overlays/LeaderboardOverlay'
import { ShelterOverlay } from './overlays/ShelterOverlay'
import { Spacing, Colors, DESIGN_WIDTH, DESIGN_HEIGHT, ASPECT_RATIO } from './ui/Theme'
import {
  currentScreen,
  activeOverlay,
  activeModal,
  setConfirmDialog,
  navigateTo,
  type ScreenType,
} from './state/GameState'
import { ConfirmDialog } from './ui/ConfirmDialog'
import { initToastManager } from './ui/Toast'

// Импорт фабрик сцен
import { AuthScene } from './scenes/AuthScene'
import { MainScene } from './scenes/MainScene'
import { BattleAttackerScene } from './scenes/BattleAttackerScene'
import { BattleDefenderScene } from './scenes/BattleDefenderScene'
import { BattleWaitScene } from './scenes/BattleWaitScene'
import { BattleResultScene } from './scenes/BattleResultScene'
import { JournalScene } from './scenes/JournalScene'
import { CollectionScene } from './scenes/CollectionScene'
import { ProfileScene } from './scenes/ProfileScene'
import { ShopScene } from './scenes/ShopScene'
// HideScene заменён на ShelterOverlay
import { MatchSearchScene } from './scenes/MatchSearchScene'
import { LoadingScene } from './scenes/LoadingScene'

// Экраны, на которых навбар скрыт
const HIDE_NAV_SCREENS = new Set<ScreenType>([
  'loading', 'auth', 'battle-attacker', 'battle-wait',
  'battle-defender', 'battle-result', 'hunt-search',
])

export class App {
  private pixiApp!: Application
  private sceneManager!: SceneManager
  private navBar!: NavBar
  private gameContainer!: Container
  private htmlContainer!: HTMLElement
  private leaderboardOverlay!: LeaderboardOverlay
  private shelterOverlay!: ShelterOverlay
  private confirmDialog!: ConfirmDialog
  private blurFilter!: BlurFilter

  async init(container: HTMLElement): Promise<void> {
    this.htmlContainer = container

    // PixiJS всегда рендерит в дизайнерском разрешении (DESIGN_WIDTH x DESIGN_HEIGHT)
    this.pixiApp = new Application()
    await this.pixiApp.init({
      background: Colors.bgDark,
      width: DESIGN_WIDTH,
      height: DESIGN_HEIGHT,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
    })

    container.appendChild(this.pixiApp.canvas as HTMLCanvasElement)

    // Корневой контейнер игры (масштабируется целиком)
    this.gameContainer = new Container()
    this.pixiApp.stage.addChild(this.gameContainer)

    // Менеджер сцен
    this.sceneManager = new SceneManager()
    this.registerScenes()
    this.gameContainer.addChild(this.sceneManager)

    // Навбар
    this.navBar = new NavBar(DESIGN_WIDTH)
    this.navBar.y = DESIGN_HEIGHT - Spacing.navHeight
    this.navBar.onNavigate((id) => {
      const screenMap: Record<string, ScreenType> = {
        shop: 'shop',
        profile: 'profile',
        main: 'main',
        journal: 'journal',
        collection: 'collection',
      }
      const screen = screenMap[id]
      if (screen) navigateTo(screen)
    })
    this.gameContainer.addChild(this.navBar)

    // Слой оверлеев (поверх навбара)
    this.blurFilter = new BlurFilter({ strength: 8, quality: 4 })
    this.leaderboardOverlay = new LeaderboardOverlay()
    this.gameContainer.addChild(this.leaderboardOverlay)

    this.shelterOverlay = new ShelterOverlay()
    this.gameContainer.addChild(this.shelterOverlay)

    // Тосты (поверх оверлеев)
    const toastManager = initToastManager()
    this.gameContainer.addChild(toastManager)

    // Модальный слой (поверх всего)
    this.confirmDialog = new ConfirmDialog()
    this.gameContainer.addChild(this.confirmDialog)
    setConfirmDialog(this.confirmDialog)

    // Подписка на модалки
    activeModal.subscribe(() => {
      const modal = activeModal.value
      if (!modal) {
        this.confirmDialog.hide()
        return
      }
      // Конкретные модалки обрабатываются через confirmDialog.open() из вызывающего кода
    })

    // Подписка на оверлей — размытие фона
    activeOverlay.subscribe(() => {
      const overlay = activeOverlay.value
      const hasOverlay = overlay !== null

      // Размытие сцены и навбара при любом оверлее
      this.sceneManager.filters = hasOverlay ? [this.blurFilter] : []
      this.navBar.filters = hasOverlay ? [this.blurFilter] : []

      // Показ/скрытие конкретных оверлеев
      if (overlay === 'leaderboard') {
        this.leaderboardOverlay.show()
      } else {
        this.leaderboardOverlay.hide()
      }

      if (overlay === 'shelter') {
        this.shelterOverlay.show()
      } else {
        this.shelterOverlay.hide()
      }
    })

    // Начальное скрытие навбара (subscribe не вызывает колбэк сразу)
    this.navBar.visible = !HIDE_NAV_SCREENS.has(currentScreen.value)

    // Подписка на смену экрана — обновляем навбар
    currentScreen.subscribe(() => {
      const screen = currentScreen.value
      const hideNav = HIDE_NAV_SCREENS.has(screen)
      this.navBar.visible = !hideNav
      this.navBar.setActive(screen === 'shop' ? 'shop'
        : screen === 'profile' || screen === 'profile-other' ? 'profile'
        : screen === 'journal' ? 'journal'
        : screen === 'collection' ? 'collection'
        : 'main')
      this.updateSceneSize()
    })

    // Стартовый размер сцен
    const sceneH = DESIGN_HEIGHT - (HIDE_NAV_SCREENS.has(currentScreen.value) ? 0 : Spacing.navHeight)
    this.sceneManager.start(DESIGN_WIDTH, sceneH)

    // Применяем letterbox
    this.applyLetterbox()
    window.addEventListener('resize', () => this.applyLetterbox())

    // Игровой цикл
    this.pixiApp.ticker.add((ticker) => {
      this.sceneManager.update(ticker.deltaMS / 1000)
    })
  }

  /** Получить LoadingScene для управления прогрессом из main.ts */
  getLoadingScene(): LoadingScene | null {
    return this.sceneManager.getScene('loading') as LoadingScene | null
  }

  private registerScenes(): void {
    this.sceneManager.register('loading', () => new LoadingScene())
    this.sceneManager.register('auth', () => new AuthScene())
    this.sceneManager.register('main', () => new MainScene())
    this.sceneManager.register('battle-attacker', () => new BattleAttackerScene())
    this.sceneManager.register('battle-defender', () => new BattleDefenderScene())
    this.sceneManager.register('battle-wait', () => new BattleWaitScene())
    this.sceneManager.register('battle-result', () => new BattleResultScene())
    // leaderboard — оверлей, не сцена
    this.sceneManager.register('journal', () => new JournalScene())
    this.sceneManager.register('collection', () => new CollectionScene())
    this.sceneManager.register('profile', () => new ProfileScene())
    this.sceneManager.register('profile-other', () => new ProfileScene())
    this.sceneManager.register('shop', () => new ShopScene())
    // hide — теперь оверлей ShelterOverlay, не сцена
    this.sceneManager.register('hunt-search', () => new MatchSearchScene())
  }

  private updateSceneSize(): void {
    const hideNav = HIDE_NAV_SCREENS.has(currentScreen.value)
    const sceneH = DESIGN_HEIGHT - (hideNav ? 0 : Spacing.navHeight)
    this.sceneManager.resize(DESIGN_WIDTH, sceneH)
  }

  /**
   * Letterbox: масштабируем canvas с фиксированным 19.5:9 в доступное пространство.
   * Чёрные полосы по бокам (pillarbox) или сверху/снизу (letterbox).
   */
  private applyLetterbox(): void {
    const canvas = this.pixiApp.canvas as HTMLCanvasElement
    const parentW = this.htmlContainer.clientWidth
    const parentH = this.htmlContainer.clientHeight
    const parentAspect = parentH / parentW

    let canvasW: number
    let canvasH: number

    if (parentAspect > ASPECT_RATIO) {
      // Окно выше чем 19.5:9 — ограничиваемся шириной, полосы сверху/снизу
      canvasW = parentW
      canvasH = parentW * ASPECT_RATIO
    } else {
      // Окно шире чем 19.5:9 — ограничиваемся высотой, полосы по бокам
      canvasH = parentH
      canvasW = parentH / ASPECT_RATIO
    }

    canvas.style.width = `${Math.round(canvasW)}px`
    canvas.style.height = `${Math.round(canvasH)}px`
    canvas.style.position = 'absolute'
    canvas.style.left = `${Math.round((parentW - canvasW) / 2)}px`
    canvas.style.top = `${Math.round((parentH - canvasH) / 2)}px`
  }
}
