/** Ответ сервера на запись сейва. */
export type PutResult =
  | { kind: 'ok'; revision: number }
  /** Кто-то (другая вкладка, устройство) записал раньше: наша копия устарела. */
  | { kind: 'conflict'; revision: number }
  | { kind: 'error' };

export interface CloudTransport {
  put(save: unknown, revision: number, keepalive: boolean): Promise<PutResult>;
}

export interface CloudSaveOptions {
  /** Пауза после последнего изменения перед отправкой. */
  debounceMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  /** Конфликт ревизий: дальше не пишем, игроку — перезагрузить страницу. */
  onConflict?: () => void;
}

/**
 * Отправка сейва на сервер (T-603): изменения копятся и уходят через `debounceMs` после
 * последнего; запросы идут строго по одному (иначе второй получил бы 409 от первого);
 * конфликт ревизий останавливает запись — молча затирать чужую копию нельзя.
 */
export class CloudSave {
  revision: number;
  conflict = false;
  private pending: unknown = null;
  private hasPending = false;
  private inFlight = false;
  private timer: unknown = null;
  private readonly transport: CloudTransport;
  private readonly debounceMs: number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;
  private readonly onConflict: () => void;

  constructor(transport: CloudTransport, revision: number, opts: CloudSaveOptions = {}) {
    this.transport = transport;
    this.revision = revision;
    this.debounceMs = opts.debounceMs ?? 2000;
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    this.onConflict = opts.onConflict ?? (() => {});
  }

  /** Новое состояние: отправится после паузы (последнее побеждает). */
  push(save: unknown): void {
    if (this.conflict) return;
    this.pending = save;
    this.hasPending = true;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      void this.flush();
    }, this.debounceMs);
  }

  /** Отправить накопленное сейчас. Пока идёт запрос — новое уйдёт следом. */
  async flush(): Promise<void> {
    if (this.conflict || this.inFlight || !this.hasPending) return;
    const save = this.pending;
    this.hasPending = false;
    this.inFlight = true;
    try {
      const result = await this.transport.put(save, this.revision, false);
      this.handle(result, save);
    } finally {
      this.inFlight = false;
    }
    if (this.hasPending && this.timer === null) await this.flush();
  }

  /**
   * Уход со страницы: отправить без ожидания (keepalive). Если запрос уже в пути, ревизия может
   * устареть — тогда сервер ответит 409, и запись просто не пройдёт (страница уже закрывается).
   */
  flushOnExit(): void {
    if (this.conflict || !this.hasPending) return;
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
    const save = this.pending;
    this.hasPending = false;
    void this.transport.put(save, this.revision, true);
  }

  private handle(result: PutResult, save: unknown): void {
    if (result.kind === 'ok') {
      this.revision = result.revision;
      return;
    }
    if (result.kind === 'conflict') {
      this.conflict = true;
      this.onConflict();
      return;
    }
    // Сеть или сервер: не теряем — повторим со следующим изменением или через паузу.
    if (!this.hasPending) {
      this.pending = save;
      this.hasPending = true;
      this.timer = this.setTimer(() => {
        this.timer = null;
        void this.flush();
      }, this.debounceMs * 2);
    }
  }
}
