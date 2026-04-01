// Тема оформления — цвета, размеры, шрифты
// Мобильный формат: портрет 16:9, разрешение 1080×1920 (совпадает с Figma)

// Фиксированное соотношение 16:9, дизайнерское разрешение = Figma
export const DESIGN_WIDTH = 1080
export const DESIGN_HEIGHT = 1920
export const ASPECT_RATIO = 16 / 9

export const Colors = {
  // Фоны
  bgDark: 0x0a0e17,
  bgPanel: 0x0d2137,
  bgCard: 0x142840,
  bgOverlay: 0x000000,

  // Текст
  textWhite: 0xffffff,
  textGray: 0x9ca3af,
  textMuted: 0x6b7280,

  // Акценты
  cyan: 0x22d3ee,
  green: 0x22c55e,
  red: 0xef4444,
  yellow: 0xf59e0b,
  purple: 0x8b5cf6,
  pink: 0xec4899,
  blue: 0x3b82f6,
  orange: 0xf97316,

  // Кнопки
  btnPrimary: 0x22d3ee,
  btnDanger: 0xef4444,
  btnSuccess: 0x22c55e,
  btnDisabled: 0x374151,

  // Навбар
  navBg: 0x111827,
  navActive: 0x22d3ee,
  navInactive: 0x6b7280,

  // Редкости
  rarityCommon: 0x9ca3af,
  rarityUncommon: 0x22c55e,
  rarityRare: 0x3b82f6,
  rarityEpic: 0x8b5cf6,
  rarityLegendary: 0xf59e0b,
  rarityMythic: 0xec4899,
} as const

export const Fonts = {
  main: 'Arial, sans-serif',
  size: {
    xs: 28,
    sm: 33,
    md: 41,
    lg: 51,
    xl: 67,
    xxl: 87,
    title: 108,
  },
} as const

export const Spacing = {
  xs: 10,
  sm: 20,
  md: 41,
  lg: 62,
  xl: 82,
  safeTop: 113,
  safeBottom: 87,
  navHeight: 154,
  buttonHeight: 123,
  buttonMinWidth: 308,
  touchTarget: 113,
} as const
