// Универсальный диалог подтверждения — «Да / Нет» поверх Modal
import { Container } from 'pixi.js'
import { Modal } from './Modal'
import { Button } from './Button'
import { Label } from './Label'
import { Colors, Fonts, Spacing, DESIGN_WIDTH, DESIGN_HEIGHT } from './Theme'

const DIALOG_WIDTH = 770
const DIALOG_HEIGHT = 462

export class ConfirmDialog extends Modal {
  private _onConfirm: (() => void) | null = null
  private _onCancel: (() => void) | null = null
  private titleLabel: Label
  private messageLabel: Label

  constructor() {
    super(DIALOG_WIDTH, DIALOG_HEIGHT)

    const content = new Container()

    // Заголовок
    this.titleLabel = new Label('Подтверждение', {
      fontSize: Fonts.size.lg,
      color: Colors.yellow,
      align: 'center',
    })
    this.titleLabel.x = Spacing.lg
    this.titleLabel.y = Spacing.lg
    content.addChild(this.titleLabel)

    // Текст сообщения
    this.messageLabel = new Label('', {
      fontSize: Fonts.size.md,
      color: Colors.textWhite,
    })
    this.messageLabel.x = Spacing.lg
    this.messageLabel.y = Spacing.lg + 82
    content.addChild(this.messageLabel)

    // Кнопка «Подтвердить»
    const btnWidth = (DIALOG_WIDTH - Spacing.lg * 3) / 2
    const confirmBtn = new Button('Да', {
      width: btnWidth,
      height: Spacing.buttonHeight,
      color: Colors.btnSuccess,
      fontSize: Fonts.size.md,
    })
    confirmBtn.x = Spacing.lg
    confirmBtn.y = DIALOG_HEIGHT - Spacing.buttonHeight - Spacing.lg
    confirmBtn.onPress(() => {
      this.hide()
      this._onConfirm?.()
    })
    content.addChild(confirmBtn)

    // Кнопка «Отмена»
    const cancelBtn = new Button('Нет', {
      width: btnWidth,
      height: Spacing.buttonHeight,
      color: Colors.btnDisabled,
      fontSize: Fonts.size.md,
    })
    cancelBtn.x = Spacing.lg * 2 + btnWidth
    cancelBtn.y = DIALOG_HEIGHT - Spacing.buttonHeight - Spacing.lg
    cancelBtn.onPress(() => {
      this.hide()
      this._onCancel?.()
    })
    content.addChild(cancelBtn)

    this.setContent(content)
    this.onClose = () => {
      this.hide()
      this._onCancel?.()
    }
  }

  /** Показать диалог с заголовком и сообщением */
  open(opts: {
    title: string
    message: string
    onConfirm: () => void
    onCancel?: () => void
  }): void {
    this.titleLabel.setText(opts.title)
    this.messageLabel.setText(opts.message)
    this._onConfirm = opts.onConfirm
    this._onCancel = opts.onCancel ?? null
    this.show(DESIGN_WIDTH, DESIGN_HEIGHT)
  }
}
