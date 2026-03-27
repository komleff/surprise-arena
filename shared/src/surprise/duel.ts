// ============================================================================
// Типы сообщений DuelRoom (Colyseus WebSocket)
// Архитектура раздел 5.2: Клиент ↔ Colyseus
// ============================================================================

import type { Action, DuelPhase, League } from './enums';
import type { DuelSnapshot } from './contracts';

// ---------------------------------------------------------------------------
// Константы типов сообщений
// ---------------------------------------------------------------------------

/** Типы сообщений DuelRoom */
export const DUEL_MSG = {
  /** Клиент → Сервер: выбор нападающего (attack / flee) */
  ATTACKER_CHOICE: 'attacker_choice',
  /** Клиент → Сервер: выбор защищающегося (defend / attack) */
  DEFENDER_CHOICE: 'defender_choice',
  /** Клиент → Сервер: защищающийся подключился к комнате */
  DEFENDER_CONNECT: 'defender_connect',
  /** Клиент → Сервер: пропустить анимацию */
  SKIP: 'skip',
  /** Сервер → Клиент: смена фазы боя */
  PHASE_CHANGE: 'phase_change',
  /** Сервер → Клиент: информация о цели */
  TARGET_INFO: 'target_info',
  /** Сервер → Клиент: нападающий сделал выбор (для защищающегося) */
  ATTACKER_CHOSEN: 'attacker_chosen',
  /** Сервер → Клиент: защищающийся сделал выбор (для нападающего) */
  DEFENDER_CHOSEN: 'defender_chosen',
  /** Сервер → Клиент: результат боя */
  RESULT: 'result',
  /** Сервер → Клиент: ошибка */
  ERROR: 'error',
  /** Сервер → Клиент: автоматическое действие (по таймауту / оффлайн) */
  AUTO_ACTION: 'auto_action',
} as const;

// ---------------------------------------------------------------------------
// Клиент → Сервер
// ---------------------------------------------------------------------------

/** Выбор нападающего: attack или flee */
export interface DuelMsg_AttackerChoice {
  /** Действие: атака или побег */
  action: Action.Attack | Action.Flee;
}

/** Выбор защищающегося: defend или attack */
export interface DuelMsg_DefenderChoice {
  /** Действие: защита или встречная атака */
  action: Action.Defend | Action.Attack;
}

/** Защищающийся подключился к комнате */
export type DuelMsg_DefenderConnect = Record<string, never>;

/** Пропуск анимации */
export type DuelMsg_Skip = Record<string, never>;

// ---------------------------------------------------------------------------
// Сервер → Клиент
// ---------------------------------------------------------------------------

/** Смена фазы боя */
export interface DuelMsg_PhaseChange {
  /** Новая фаза */
  phase: DuelPhase;
  /** Оставшееся время на действие (мс), если фаза предполагает выбор */
  timeoutMs?: number;
}

/** Информация о цели (отправляется при подключении) */
export interface DuelMsg_TargetInfo {
  /** Идентификатор профиля (отсутствует для ботов) */
  id?: string;
  /** Отображаемое имя */
  displayName: string;
  /** Масса (г) */
  weight: number;
  /** Лига */
  league: League;
  /** Цель — бот */
  isBot: boolean;
}

/** Нападающий сделал выбор (уведомление защищающемуся) */
export interface DuelMsg_AttackerChosen {
  /** Выбранное действие */
  action: Action;
}

/** Защищающийся сделал выбор (уведомление нападающему) */
export interface DuelMsg_DefenderChosen {
  /** Выбранное действие */
  action: Action;
}

/** Результат боя — полный снимок */
export type DuelMsg_Result = DuelSnapshot;

/** Ошибка в ходе боя */
export interface DuelMsg_Error {
  /** Код ошибки */
  code: string;
  /** Описание ошибки */
  message: string;
}

/** Автоматическое действие (по таймауту или оффлайн) */
export interface DuelMsg_AutoAction {
  /** Сторона, за которую выполнено действие */
  side: 'attacker' | 'defender';
  /** Автоматически выбранное действие */
  action: Action;
  /** Причина автоматического действия */
  reason: 'timeout' | 'offline';
}
