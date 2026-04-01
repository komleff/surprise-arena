// Сцена магазина — покупка билетов, осколков и VIP
import { Container } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { ScrollableList } from '../ui/ScrollableList'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { popScreen, navigateTo, isLoading, profileData } from '../state/GameState'
import { metaClient, authToken } from '../api/metaClient'
import { platformManager } from '../platform'
import type { ShopCatalog, TicketPackage, ShardPackage, VipPackage } from '@surprise-arena/shared'

export class ShopScene extends BaseScene {
  private scrollList: ScrollableList | null = null
  private unsubscribes: (() => void)[] = []

  onEnter(): void {
    this.removeChildren()
    this.unsubscribes = []

    // Заголовок
    const title = new Label('Магазин', {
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

    // Список товаров
    const listY = Spacing.safeTop + Spacing.xl + Spacing.lg
    const listHeight = this.screenHeight - listY - Spacing.safeBottom
    this.scrollList = new ScrollableList(this.screenWidth - Spacing.md * 2, listHeight)
    this.scrollList.x = Spacing.md
    this.scrollList.y = listY
    this.addChild(this.scrollList)

    // Загрузка каталога
    this._loadCatalog()
  }

  /** Загрузка каталога магазина */
  private async _loadCatalog(): Promise<void> {
    isLoading.value = true
    try {
      const catalog = await metaClient.getShopCatalog()
      this._renderCatalog(catalog)
    } catch (err) {
      console.error('[ShopScene] Ошибка загрузки каталога:', err)
    } finally {
      isLoading.value = false
    }
  }

  /** Отрисовка каталога по секциям */
  private _renderCatalog(catalog: ShopCatalog): void {
    if (!this.scrollList) return
    this.scrollList.clear()

    const rowWidth = this.screenWidth - Spacing.md * 2

    // Секция «Бесплатно» — реклама за награды
    this._addRewardedAdSection(rowWidth)

    // Секция «Билеты»
    if (catalog.ticketPackages.length > 0) {
      this._addSectionHeader('Билеты')
      for (const pkg of catalog.ticketPackages) {
        this._addTicketItem(pkg, rowWidth)
      }
    }

    // Секция «Осколки»
    if (catalog.shardPackages.length > 0) {
      this._addSectionHeader('Осколки')
      for (const pkg of catalog.shardPackages) {
        this._addShardItem(pkg, rowWidth)
      }
    }

    // Секция «VIP»
    if (catalog.vipPackages.length > 0) {
      this._addSectionHeader('VIP')
      for (const pkg of catalog.vipPackages) {
        this._addVipItem(pkg, rowWidth)
      }
    }

    // Заглушки «Скоро!»
    this._addComingSoonSection(rowWidth)

    // Dev-панель (только Standalone)
    if (__PLATFORM__ === 'standalone') {
      this._addDevSection(rowWidth)
    }
  }

  /** Заголовок секции */
  private _addSectionHeader(text: string): void {
    if (!this.scrollList) return

    const header = new Container()
    const label = new Label(text, {
      fontSize: Fonts.size.lg,
      color: Colors.yellow,
    })
    label.x = Spacing.sm
    label.y = Spacing.sm
    header.addChild(label)

    // Прокси-элемент для высоты
    const spacer = new Container()
    spacer.y = Fonts.size.lg + Spacing.md
    header.addChild(spacer)

    this.scrollList.addItem(header)
  }

  /** Строка товара — пакет билетов (покупка за осколки) */
  private _addTicketItem(pkg: TicketPackage, rowWidth: number): void {
    if (!this.scrollList) return

    const row = this._createItemRow(
      `${pkg.tickets} билетов`,
      `${pkg.priceShards} осколков`,
      rowWidth,
      () => this._buyItem(pkg.skuId),
    )
    this.scrollList.addItem(row)
  }

  /** Строка товара — пакет осколков (платформенная валюта) */
  private _addShardItem(pkg: ShardPackage, rowWidth: number): void {
    if (!this.scrollList) return

    const row = this._createItemRow(
      `${pkg.shards} осколков`,
      `${pkg.price} ${pkg.currency}`,
      rowWidth,
      () => this._buyShards(pkg.skuId, pkg.price),
    )
    this.scrollList.addItem(row)
  }

  /** Строка товара — VIP-пакет */
  private _addVipItem(pkg: VipPackage, rowWidth: number): void {
    if (!this.scrollList) return

    const durationText = pkg.durationHours >= 24
      ? `${Math.floor(pkg.durationHours / 24)} дн.`
      : `${pkg.durationHours} ч.`

    const row = this._createItemRow(
      `VIP ${durationText}`,
      `${pkg.price} ${pkg.currency}`,
      rowWidth,
      () => this._buyVip(pkg.skuId, pkg.price),
    )
    this.scrollList.addItem(row)
  }

  /** Универсальная строка товара */
  private _createItemRow(
    name: string,
    priceText: string,
    rowWidth: number,
    onBuy: () => void,
  ): Container {
    const rowHeight = 144
    const row = new Container()

    const bg = new Panel(rowWidth, rowHeight, { color: Colors.bgPanel })
    row.addChild(bg)

    // Название
    const nameLabel = new Label(name, {
      fontSize: Fonts.size.md,
      color: Colors.textWhite,
    })
    nameLabel.x = Spacing.md
    nameLabel.y = Spacing.sm
    row.addChild(nameLabel)

    // Цена
    const priceLabel = new Label(priceText, {
      fontSize: Fonts.size.sm,
      color: Colors.textGray,
    })
    priceLabel.x = Spacing.md
    priceLabel.y = rowHeight - Fonts.size.sm - Spacing.sm
    row.addChild(priceLabel)

    // Кнопка «Купить»
    const buyBtn = new Button('Купить', {
      width: 231,
      height: 92,
      color: Colors.btnSuccess,
      fontSize: Fonts.size.sm,
    })
    buyBtn.x = rowWidth - 231 - Spacing.sm
    buyBtn.y = (rowHeight - 92) / 2
    buyBtn.onPress(onBuy)
    row.addChild(buyBtn)

    return row
  }

  /** Покупка товара за осколки (билеты) */
  private async _buyItem(skuId: string): Promise<void> {
    isLoading.value = true
    try {
      await metaClient.buyItem(skuId)
      // Перезагружаем каталог для обновления доступности
      await this._loadCatalog()
    } catch (err) {
      console.error('[ShopScene] Ошибка покупки:', err)
    } finally {
      isLoading.value = false
    }
  }

  /** Покупка осколков через платформу */
  private async _buyShards(skuId: string, _price: number): Promise<void> {
    isLoading.value = true
    try {
      // Инициируем платформенную покупку
      const paymentAdapter = platformManager.getPaymentAdapter()
      if (!paymentAdapter) throw new Error('Платёжный адаптер недоступен')
      const purchase = await paymentAdapter.purchase(skuId)
      await metaClient.buyShards(skuId, purchase.purchaseToken, purchase.signature)
      await this._loadCatalog()
    } catch (err) {
      console.error('[ShopScene] Ошибка покупки осколков:', err)
    } finally {
      isLoading.value = false
    }
  }

  /** Покупка VIP через платформу */
  private async _buyVip(skuId: string, _price: number): Promise<void> {
    isLoading.value = true
    try {
      const paymentAdapter = platformManager.getPaymentAdapter()
      if (!paymentAdapter) throw new Error('Платёжный адаптер недоступен')
      const purchase = await paymentAdapter.purchase(skuId)
      await metaClient.buyVip(skuId, purchase.purchaseToken, purchase.signature)
      await this._loadCatalog()
    } catch (err) {
      console.error('[ShopScene] Ошибка покупки VIP:', err)
    } finally {
      isLoading.value = false
    }
  }

  /** Секция рекламы за награды */
  private _addRewardedAdSection(rowWidth: number): void {
    if (!this.scrollList) return

    const adInfo = profileData.value?.rewardedAds
    const claimsToday = adInfo?.claimsToday ?? 0
    const maxPerDay = adInfo?.maxPerDay ?? 3
    const canWatch = claimsToday < maxPerDay

    this._addSectionHeader('Бесплатно')

    const row = new Container()
    const rowHeight = 144

    const bg = new Panel(rowWidth, rowHeight, { color: Colors.bgPanel })
    row.addChild(bg)

    const nameLabel = new Label(`Смотреть рекламу (${claimsToday}/${maxPerDay})`, {
      fontSize: Fonts.size.md,
      color: Colors.textWhite,
    })
    nameLabel.x = Spacing.md
    nameLabel.y = Spacing.sm
    row.addChild(nameLabel)

    const rewardLabel = new Label('+1 билет', {
      fontSize: Fonts.size.sm,
      color: Colors.green,
    })
    rewardLabel.x = Spacing.md
    rewardLabel.y = rowHeight - Fonts.size.sm - Spacing.sm
    row.addChild(rewardLabel)

    const adBtn = new Button(canWatch ? 'Смотреть' : 'Лимит', {
      width: 231,
      height: 92,
      color: canWatch ? Colors.btnSuccess : Colors.btnDisabled,
      fontSize: Fonts.size.sm,
    })
    adBtn.x = rowWidth - 231 - Spacing.sm
    adBtn.y = (rowHeight - 92) / 2
    if (canWatch) {
      adBtn.onPress(() => this._watchRewardedAd())
    }
    row.addChild(adBtn)

    this.scrollList.addItem(row)
  }

  /** Просмотр рекламного видео за награду */
  private async _watchRewardedAd(): Promise<void> {
    isLoading.value = true
    try {
      const adsProvider = platformManager.getAdsProvider()
      if (!adsProvider) throw new Error('Рекламный провайдер недоступен')
      const adResult = await adsProvider.showRewardedAd('daily_bonus')
      if (adResult.status !== 'completed') return
      const { generateUUID } = await import('../utils/uuid')
      const idempotencyKey = generateUUID()
      const signature = adResult.providerPayload ? JSON.stringify(adResult.providerPayload) : undefined
      await metaClient.claimReward('ticket', idempotencyKey, signature)
      // Обновляем профиль и каталог
      profileData.value = await metaClient.bootstrap()
      await this._loadCatalog()
    } catch (err) {
      console.error('[ShopScene] Ошибка просмотра рекламы:', err)
    } finally {
      isLoading.value = false
    }
  }

  /** Заглушки «Скоро!» для будущих фич */
  private _addComingSoonSection(rowWidth: number): void {
    if (!this.scrollList) return

    const items = [
      { name: 'Скины', description: 'Уникальные образы для яйца' },
      { name: 'Боевой пропуск', description: 'Сезонные награды и задания' },
    ]

    for (const item of items) {
      const row = new Container()
      const rowHeight = 144

      const bg = new Panel(rowWidth, rowHeight, { color: Colors.bgCard })
      row.addChild(bg)

      const nameLabel = new Label(item.name, {
        fontSize: Fonts.size.md,
        color: Colors.textMuted,
      })
      nameLabel.x = Spacing.md
      nameLabel.y = Spacing.sm
      row.addChild(nameLabel)

      const descLabel = new Label(item.description, {
        fontSize: Fonts.size.sm,
        color: Colors.textGray,
      })
      descLabel.x = Spacing.md
      descLabel.y = rowHeight - Fonts.size.sm - Spacing.sm
      row.addChild(descLabel)

      const badge = new Label('Скоро!', {
        fontSize: Fonts.size.sm,
        color: Colors.yellow,
      })
      badge.x = rowWidth - 160
      badge.y = (rowHeight - Fonts.size.sm) / 2
      row.addChild(badge)

      this.scrollList.addItem(row)
    }
  }

  /** Dev-панель для тестирования (Standalone) */
  private _addDevSection(rowWidth: number): void {
    if (!this.scrollList) return

    this._addSectionHeader('🛠 DEV: Тестирование')

    const devActions = [
      { label: '+10 билетов', endpoint: '/api/v1/dev/give-tickets', body: { count: 10 } },
      { label: '+100 осколков', endpoint: '/api/v1/dev/give-shards', body: { count: 100 } },
      { label: 'Масса → 500г', endpoint: '/api/v1/dev/set-weight', body: { weight: 500 } },
      { label: 'VIP 24h', endpoint: '/api/v1/dev/grant-vip', body: { hours: 24 } },
      { label: 'Снять блокировку', endpoint: '/api/v1/dev/clear-lock', body: undefined },
    ]

    for (const action of devActions) {
      const row = this._createDevRow(action.label, rowWidth, async () => {
        isLoading.value = true
        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' }
          const token = authToken.value
          if (token) {
            headers['Authorization'] = `Bearer ${token}`
            headers['x-profile-id'] = token
          }
          await fetch(action.endpoint, {
            method: 'POST',
            headers,
            body: action.body ? JSON.stringify(action.body) : undefined,
          })
          profileData.value = await metaClient.bootstrap()
        } catch (err) {
          console.error(`[ShopScene] Dev-действие "${action.label}" ошибка:`, err)
        } finally {
          isLoading.value = false
        }
      })
      this.scrollList.addItem(row)
    }
  }

  /** Строка dev-кнопки */
  private _createDevRow(label: string, rowWidth: number, onPress: () => void): Container {
    const rowHeight = 108
    const row = new Container()

    const bg = new Panel(rowWidth, rowHeight, { color: 0x332800 })
    row.addChild(bg)

    const nameLabel = new Label(label, {
      fontSize: Fonts.size.md,
      color: Colors.yellow,
    })
    nameLabel.x = Spacing.md
    nameLabel.y = (rowHeight - Fonts.size.md) / 2
    row.addChild(nameLabel)

    const btn = new Button('▶', {
      width: 160,
      height: 72,
      color: 0x665500,
      fontSize: Fonts.size.sm,
    })
    btn.x = rowWidth - 160 - Spacing.sm
    btn.y = (rowHeight - 72) / 2
    btn.onPress(onPress)
    row.addChild(btn)

    return row
  }

  onExit(): void {
    for (const unsub of this.unsubscribes) unsub()
    this.unsubscribes = []
  }
}
