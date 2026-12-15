/**
 * Guarda en orden y sin repetir: si llegan varios cambios de lo mismo mientras se guarda,
 * solo se envía el último. Lo que falla queda pendiente para reintentar.
 */
export class SaveQueue {
  private pending = new Map<string, () => Promise<void>>();
  private running = false;

  constructor(private onChange: (s: { pending: number; error: string | null }) => void) {}

  get size() {
    return this.pending.size;
  }

  add(key: string, job: () => Promise<void>) {
    // se reinserta al final para respetar el orden de los cambios
    this.pending.delete(key);
    this.pending.set(key, job);
    void this.run();
  }

  async run() {
    if (this.running) return;
    this.running = true;
    let error: string | null = null;
    this.onChange({ pending: this.pending.size, error });
    while (this.pending.size) {
      const [key, job] = this.pending.entries().next().value!;
      try {
        await job();
        if (this.pending.get(key) === job) this.pending.delete(key);
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
        break;
      }
    }
    this.running = false;
    this.onChange({ pending: this.pending.size, error });
  }
}
