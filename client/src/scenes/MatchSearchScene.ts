// Экран поиска соперника — по макету Figma
// Показываем игрока слева, "?" справа, при нахождении соперника — подставляем яйцо

import { Container, Text, TextStyle, Sprite, Texture, Assets } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { popScreen, pushScreen, profileData } from '../state/GameState'
import * as DuelClient from '../services/DuelClient'
import { DuelPhase } from '@surprise-arena/shared'

const FONT = "'Lilita One Rus', 'Lilita One', Arial, sans-serif"
const W = '/wait/'
const F = '/find/'

/** Искусственная задержка перед переходом к бою (мс) */
const FOUND_DELAY_MS = 2000

export class MatchSearchScene extends BaseScene {
  private unsubs: (() => void)[] = []
  private searchTime = 0
  private pulseTime = 0

  // Элементы, которые меняются при нахождении соперника
  private titleText!: Text
  private oppContainer!: Container
  private questionText!: Text
  private searchIcon!: Sprite
  // Флаг: соперник найден, ждём задержку
  private foundPhase: DuelPhase | null = null
  private foundTimer = 0

  override onEnter(): void {
    this.removeChildren()
    this.unsubs = []
    this.searchTime = 0
    this.pulseTime = 0
    this.foundPhase = null
    this.foundTimer = 0
    this.loadAssets()
  }

  override onExit(): void {
    this.unsubs.forEach(fn => fn())
    this.unsubs = []
  }

  override update(dt: number): void {
    if (!this.titleText) return

    // Задержка после нахождения соперника
    if (this.foundPhase) {
      this.foundTimer += dt * 1000
      if (this.foundTimer >= FOUND_DELAY_MS) {
        const phase = this.foundPhase
        this.foundPhase = null
        if (phase === DuelPhase.AttackerChoice) {
          pushScreen('battle-attacker')
        } else if (phase === DuelPhase.DefenderChoice) {
          pushScreen('battle-defender')
        }
      }
      return
    }

    this.searchTime += dt

    // Пульсация блока "?" соперника
    this.pulseTime += dt * 3
    const scale = 1 + Math.sin(this.pulseTime) * 0.05
    this.oppContainer.scale.set(scale)
    this.oppContainer.pivot.set(862, 764)
    this.oppContainer.position.set(862, 764)
  }

  // =========================================================================

  private async loadAssets(): Promise<void> {
    try {
      const textures = await Assets.load([
        W + 'search_opponent_bg.png',
        W + 'search_opponent_vfx.png',
        W + 'egg_player.png',
        W + 'egg.png',
        W + 'egg_opponent.png',
        W + 'back_button 1.png',
        W + 'search.png',
        F + 'ava 1.png',
        F + 'cup.png',
      ]) as Record<string, Texture>

      const t = (path: string) => textures[path] as Texture
      this.buildScene(t)
    } catch (err) {
      console.warn('[MatchSearchScene] Ошибка загрузки ассетов:', err)
    }
  }

  // =========================================================================
  // Утилиты
  // =========================================================================

  private spr(tex: Texture, x: number, y: number, w: number): Sprite {
    const s = new Sprite(tex)
    s.scale.set(w / tex.width)
    s.position.set(x, y)
    return s
  }

  private txt(str: string, opts: {
    fontSize: number; fill: number
    dropShadow?: { color: number; distance: number; blur: number }
    align?: 'left' | 'center' | 'right'
  }): Text {
    const style: Partial<TextStyle> = {
      fontFamily: FONT,
      fontSize: opts.fontSize,
      fill: opts.fill,
      fontWeight: 'bold',
      letterSpacing: 2,
      align: opts.align ?? 'left',
    }
    if (opts.dropShadow) {
      (style as Record<string, unknown>).dropShadow = true;
      (style as Record<string, unknown>).dropShadowColor = opts.dropShadow.color;
      (style as Record<string, unknown>).dropShadowAngle = Math.PI / 2;
      (style as Record<string, unknown>).dropShadowDistance = opts.dropShadow.distance;
      (style as Record<string, unknown>).dropShadowBlur = opts.dropShadow.blur
    }
    return new Text({ text: str, style: new TextStyle(style) })
  }

  // =========================================================================
  // Построение сцены
  // =========================================================================

  private buildScene(t: (p: string) => Texture): void {
    // === Фон: Figma (0, 0, w=1080, h=1920) ===
    this.addChild(this.spr(t(W + 'search_opponent_bg.png'), 0, 0, 1080))

    // === VFX: Figma (0, 0, w=1080) ===
    this.addChild(this.spr(t(W + 'search_opponent_vfx.png'), 0, 0, 1080))

    // === Кнопка "Отмена": Figma (44, 63, w=200, h=98) ===
    const cancelBtn = new Container()
    cancelBtn.eventMode = 'static'
    cancelBtn.cursor = 'pointer'
    cancelBtn.addChild(this.spr(t(W + 'back_button 1.png'), 44, 63, 200))

    const cancelText = this.txt('Отмена', {
      fontSize: 37, fill: 0xf9fade,
      dropShadow: { color: 0x841023, distance: 3, blur: 1 },
    })
    cancelText.anchor.set(0.5, 0.5)
    cancelText.position.set(144, 112)
    cancelBtn.addChild(cancelText)

    cancelBtn.on('pointerdown', () => {
      DuelClient.disconnect()
      popScreen()
    })
    this.addChild(cancelBtn)

    // === Заголовок "Ищем соперника...": center (540, 244), size=50, #f9fade ===
    this.titleText = this.txt('Ищем соперника...', {
      fontSize: 50, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    this.titleText.anchor.set(0.5, 0.5)
    this.titleText.position.set(540, 244)
    this.addChild(this.titleText)

    // =======================================================================
    // Левый игрок (я)
    // =======================================================================

    // Аватар: Figma (52, 416, w=94)
    this.addChild(this.spr(t(F + 'ava 1.png'), 52, 416, 94))

    // Имя: (157, 422), size=30, #f9fade
    const profile = profileData.value?.profile
    const nameText = this.txt(profile?.displayName ?? '—', {
      fontSize: 30, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    nameText.position.set(157, 422)
    this.addChild(nameText)

    // Место: (158, 463), size=37
    const rankText = this.txt('МЕСТО:    —', {
      fontSize: 37, fill: 0xf9fade,
      dropShadow: { color: 0x084a5b, distance: 3, blur: 1 },
    })
    rankText.position.set(158, 463)
    this.addChild(rankText)

    // Кубок: (383, 464, w=41)
    this.addChild(this.spr(t(F + 'cup.png'), 383, 464, 41))

    // Подложка яйца: Figma (60, 578, w=327)
    this.addChild(this.spr(t(W + 'egg_player.png'), 60, 578, 327))

    // Яйцо: Figma (132, 624, w=181)
    this.addChild(this.spr(t(W + 'egg.png'), 132, 624, 181))

    // Масса: center (226, 887), size=82, #fcdf50
    const weightText = this.txt(`${Math.round(profile?.weight ?? 0)}гр`, {
      fontSize: 82, fill: 0xfcdf50,
      dropShadow: { color: 0x234862, distance: 5, blur: 2 },
    })
    weightText.anchor.set(0.5, 0.5)
    weightText.position.set(226, 887)
    this.addChild(weightText)

    // =======================================================================
    // Правый блок — "?" соперник (пульсирует)
    // =======================================================================

    this.oppContainer = new Container()

    // egg_opponent: Figma (699, 575, w=325, h=379)
    this.oppContainer.addChild(this.spr(t(W + 'egg_opponent.png'), 699, 575, 325))

    // "?": center (867, 753), size=185, #4732b7
    this.questionText = this.txt('?', {
      fontSize: 185, fill: 0x4732b7, align: 'center',
    })
    this.questionText.anchor.set(0.5, 0.5)
    this.questionText.position.set(867, 753)
    this.oppContainer.addChild(this.questionText)

    // Лупа: Figma (932, 886, w=83)
    this.searchIcon = this.spr(t(W + 'search.png'), 932, 886, 83)
    this.oppContainer.addChild(this.searchIcon)

    this.addChild(this.oppContainer)

    // =======================================================================
    // Подписки на сигналы
    // =======================================================================

    this.unsubs.push(
      DuelClient.duelPhase.subscribe(() => this.checkPhase()),
    )

    this.unsubs.push(
      DuelClient.targetInfo.subscribe(() => this.checkTarget()),
    )

    this.unsubs.push(
      DuelClient.duelError.subscribe(() => {
        const err = DuelClient.duelError.value
        if (err) {
          this.titleText.text = err
          this.titleText.style.fill = 0xff4444
        }
      }),
    )

    // Проверяем текущее состояние (race condition)
    this.checkPhase()
    this.checkTarget()
  }

  // =========================================================================
  // Логика
  // =========================================================================

  private checkPhase(): void {
    const phase = DuelClient.duelPhase.value
    if (phase === DuelPhase.AttackerChoice || phase === DuelPhase.DefenderChoice) {
      if (!this.foundPhase) {
        // Запускаем задержку 2 сек, показываем "Соперник найден!"
        this.foundPhase = phase
        this.foundTimer = 0
        this.showFound()
      }
    }
  }

  private checkTarget(): void {
    const info = DuelClient.targetInfo.value
    if (info) {
      // Обновляем заголовок если ещё в режиме поиска
      if (!this.foundPhase) {
        this.titleText.text = `Соперник: ${info.displayName}`
      }
    }
  }

  /** Соперник найден — меняем UI */
  private showFound(): void {
    // Обновляем заголовок
    this.titleText.text = 'Соперник найден!'

    // Убираем пульсацию
    this.oppContainer.scale.set(1)
    this.oppContainer.pivot.set(0, 0)
    this.oppContainer.position.set(0, 0)

    // Скрываем "?" и лупу
    this.questionText.visible = false
    this.searchIcon.visible = false

    // Показываем egg_player с яйцом вместо egg_opponent
    // Переиспользуем загруженные текстуры
    const eggPlayerTex = Assets.get(W + 'egg_player.png') as Texture
    const eggTex = Assets.get(W + 'egg.png') as Texture

    if (eggPlayerTex && eggTex) {
      // Скрываем egg_opponent (первый child)
      const oppBg = this.oppContainer.getChildAt(0)
      if (oppBg) oppBg.visible = false

      // Добавляем egg_player + egg на правую сторону
      // Зеркалим, чтобы было симметрично: bg (699, 575, w=327), egg (773, 624, w=181)
      const newBg = this.spr(eggPlayerTex, 0, 575, 327)
      newBg.anchor.set(0, 0)
      newBg.scale.x = -327 / eggPlayerTex.width
      newBg.x = 699 + 327
      this.oppContainer.addChild(newBg)

      this.oppContainer.addChild(this.spr(eggTex, 773, 624, 181))

      // Показываем вес соперника
      const info = DuelClient.targetInfo.value
      if (info) {
        const oppWeight = this.txt(`${Math.round(info.weight)}гр`, {
          fontSize: 82, fill: 0xfcdf50,
          dropShadow: { color: 0x234862, distance: 5, blur: 2 },
        })
        oppWeight.anchor.set(0.5, 0.5)
        oppWeight.position.set(862, 887)
        this.oppContainer.addChild(oppWeight)
      }
    }
  }

  override dispose(): void {
    this.unsubs.forEach(fn => fn())
    this.unsubs = []
    super.dispose()
  }
}
