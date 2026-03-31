// Сцена магазина — покупка билетов, осколков и VIP
import { Container } from 'pixi.js'
import { BaseScene } from './BaseScene'
import { Button } from '../ui/Button'
import { Panel } from '../ui/Panel'
import { Label } from '../ui/Label'
import { ScrollableList } from '../ui/ScrollableList'
import { Colors, Fonts, Spacing } from '../ui/Theme'
import { popScreen, isLoading } from '../state/GameState'
import { metaClient } from '../api/metaClient'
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
    backBtn.onPress(() => popScreen())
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

  onExit(): void {
    for (const unsub of this.unsubscribes) unsub()
    this.unsubscribes = []
  }
}
