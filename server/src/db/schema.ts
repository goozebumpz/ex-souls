import type { Generated } from 'kysely';

/**
 * Схема БД (docs/server-plan.md §3). Время — мс Unix (серверные часы), JSON — текстом.
 * Меняется только миграциями (db/migrations.ts).
 */
export interface Database {
  /** Гостевые аккаунты (T-603): токен хранится только хешем. */
  accounts: {
    id: Generated<number>;
    token_hash: string;
    created_at: number;
    last_seen_at: number;
  };
  /** Сейв профиля (T-603): документ JSON, версия формата, ревизия против перезаписи. */
  profiles: {
    account_id: number;
    save_json: string;
    format_version: number;
    revision: number;
    updated_at: number;
  };
  /** Вылазки (T-605): открытая при загрузке = смерть. */
  sorties: {
    id: string;
    account_id: number;
    location_id: string;
    started_at: number;
    ended_at: number | null;
    outcome: string | null;
    /** Параметры, выданные сервером: сид варианта, знамение, стадия чумы, ночь. */
    params_json: string;
  };
  /** Мировое состояние, общее для всех (победы над боссами, переключатели, знамение). */
  world: {
    key: string;
    value_json: string;
    updated_at: number;
  };
  /** Версии конфига игры (T-604): активна одна; откат — T-607, редактор — админка. */
  configs: {
    id: Generated<number>;
    version: number;
    data_json: string;
    comment: string;
    created_at: number;
    active: number;
  };
  /** Телеметрия (T-606). */
  events: {
    id: Generated<number>;
    account_id: number | null;
    type: string;
    at: number;
    data_json: string;
  };
}
