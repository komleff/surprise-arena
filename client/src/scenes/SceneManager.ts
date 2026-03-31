// Менеджер сцен — управляет стеком экранов и переключением
import { Container } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { currentScreen, type ScreenType } from '../state/GameState'

type SceneFactory = () => BaseScene

export class SceneManager extends Container {
  private factories = new Map<ScreenType, SceneFactory>()
  private scenes = new Map<ScreenType, BaseScene>()
  private activeScene: BaseScene | null = null
  private activeId: ScreenType | null = null
  private _width = 0
  private _height = 0
  private unsubscribe: (() => void) | null = null

  constructor() {
    super()
  }

  /** Зарегистрировать фабрику сцены */
  register(id: ScreenType, factory: SceneFactory): void {
    this.factories.set(id, factory)
  }

  /** Начать слушать изменения навигации */
  start(w: number, h: number): void {
    this._width = w
    this._height = h
    this.unsubscribe = currentScreen.subscribe(() => {
      this.switchTo(currentScreen.value)
    })
    // Показать текущий экран
    this.switchTo(currentScreen.value)
  }

  /** Переключиться на сцену */
  private switchTo(id: ScreenType): void {
    if (this.activeId === id) return

    // Скрыть текущую
    if (this.activeScene) {
      this.activeScene.onExit()
      this.removeChild(this.activeScene)
    }

    // Получить или создать сцену
    let scene = this.scenes.get(id)
    if (!scene) {
      const factory = this.factories.get(id)
      if (!factory) {
        console.warn(`[SceneManager] Сцена не зарегистрирована: ${id}`)
        return
      }
      scene = factory()
      scene.resize(this._width, this._height)
      this.scenes.set(id, scene)
    }

    this.activeScene = scene
    this.activeId = id
    this.addChild(scene)
    scene.onEnter()
  }

  /** Получить сцену по id (если уже создана) */
  getScene(id: ScreenType): BaseScene | null {
    return this.scenes.get(id) ?? null
  }

  /** Обновление размеров при ресайзе */
  resize(w: number, h: number): void {
    this._width = w
    this._height = h
    // Обновляем все кэшированные сцены
    for (const scene of this.scenes.values()) {
      scene.resize(w, h)
    }
  }

  /** Обновление активной сцены каждый кадр */
  update(dt: number): void {
    this.activeScene?.update(dt)
  }

  /** Очистка */
  dispose(): void {
    this.unsubscribe?.()
    for (const scene of this.scenes.values()) {
      scene.dispose()
    }
    this.scenes.clear()
  }
}
