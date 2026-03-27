// ============================================================================
// Перечисления игровой логики — Арена Сюрпризов
// Единый источник для клиента и сервера
// ============================================================================

/**
 * Лига игрока.
 * Двухпороговая модель: вход при surpriseEnterThreshold,
 * выход при surpriseExitThreshold.
 */
export enum League {
  /** Безопасная лига для набора массы */
  Growth = 'growth',
  /** Рискованная лига с разбиванием и коллекцией */
  Surprise = 'surprise',
}

/**
 * Действие игрока в бою.
 * Нападающий: attack / flee (defend недоступен).
 * Защищающийся: defend / attack (flee недоступен).
 */
export enum Action {
  /** Атака — риск разбивания при поражении в Лиге сюрпризов */
  Attack = 'attack',
  /** Защита — порог удержания, без разбивания */
  Defend = 'defend',
  /** Побег — налог 5%, возможен перехват */
  Flee = 'flee',
}

/**
 * Тип исхода боя — 10 вариантов.
 * Хранится в БД (surprise_duels.outcome_type VARCHAR(24)).
 * Определяет анимацию и экран результата для каждого участника.
 */
export enum BattleOutcome {
  /** Нападающий победил в бою */
  AttackerWin = 'attacker_win',
  /** Нападающий проиграл без разбивания (Лига роста) */
  AttackerLose = 'attacker_lose',
  /** Нападающий разбит (attack + Лига сюрпризов + поражение) */
  AttackerBreak = 'attacker_break',
  /** Защитник победил встречной атакой */
  DefenderWin = 'defender_win',
  /** Защитник проиграл встречную атаку без разбивания */
  DefenderLose = 'defender_lose',
  /** Защитник разбит (attack + Лига сюрпризов + поражение) */
  DefenderBreak = 'defender_break',
  /** Защитник удержал позицию (defend → победа) */
  DefendHold = 'defend_hold',
  /** Защитник проиграл через defend (без разбивания, порог удержания) */
  DefendLose = 'defend_lose',
  /** Успешный побег — налог 5%, бой не произошёл */
  FleeSuccess = 'flee_success',
  /** Побег перехвачен — автоматический проигрыш беглеца */
  FleeIntercept = 'flee_intercept',
}

/**
 * Фаза комнаты DuelRoom (Colyseus).
 * Жизненный цикл: created → attacker_choice → defender_wait_connect →
 * defender_choice → resolving → resolved → closing.
 */
export enum DuelPhase {
  /** DuelCoordinator создал комнату, нападающий подключён */
  Created = 'created',
  /** Нападающий выбирает attack / flee (таймер 15 сек) */
  AttackerChoice = 'attacker_choice',
  /** Попытка подключить защищающегося */
  DefenderWaitConnect = 'defender_wait_connect',
  /** Защищающийся выбирает defend / attack (таймер 20 сек) */
  DefenderChoice = 'defender_choice',
  /** DuelResolver рассчитывает исход */
  Resolving = 'resolving',
  /** DuelSettlementService применил результат, клиенты получили ответ */
  Resolved = 'resolved',
  /** Комната закрывается */
  Closing = 'closing',
}

/**
 * Тип записи в журнале событий.
 * Хранится в БД (surprise_battle_log.entry_type VARCHAR(24)).
 */
export enum JournalEntryType {
  /** Результат боя (победа, поражение, разбивание, перехват и т.д.) */
  BattleResult = 'battle_result',
  /** Начисление ежечасного приза (Осколки или премиум) */
  HourlyPrize = 'hourly_prize',
  /** Исключение из рейтинга по неактивности */
  LeaderboardDropout = 'leaderboard_dropout',
  /** Системное уведомление */
  System = 'system',
}

/**
 * Редкость фигурки — 6 уровней.
 * Определяется позицией проигравшего на старте боя.
 * Шанс повышения: без премиума 5%, премиум 10%, VIP 15%.
 */
export enum Rarity {
  /** 201+ позиция */
  Common = 'common',
  /** 51–200 позиция */
  Uncommon = 'uncommon',
  /** 11–50 позиция */
  Rare = 'rare',
  /** 2–10 позиция */
  Epic = 'epic',
  /** 1-я позиция */
  Legendary = 'legendary',
  /** Повышение редкости (шанс 5% / 10% / 15%) */
  Mythic = 'mythic',
}

/**
 * Режим боя — определяет, как был инициирован бой.
 * Хранится в БД (surprise_duels.mode VARCHAR(16)).
 */
export enum DuelMode {
  /** Случайный подбор — ±30%/±60%, боты в Лиге роста */
  Hunt = 'hunt',
  /** Целевая атака из рейтинга — минимум 300 г, задержка 15 мин */
  Raid = 'raid',
  /** Ответный рейд из журнала — задержка обходится */
  Revenge = 'revenge',
}

/**
 * Целевая платформа.
 * Определяет SDK, монетизацию и рекламное видео.
 */
export enum Platform {
  /** Яндекс Игры — Yandex Games SDK, Яны */
  Yandex = 'yandex',
  /** ВКонтакте — VK Bridge, Голоса */
  VK = 'vk',
  /** Одноклассники — OK SDK (пострелиз) */
  OK = 'ok',
  /** Автономная сборка — без монетизации и рекламы */
  Standalone = 'standalone',
}
