/** Reads the sentences of an answer one after another, preparing the next while one plays. */

export interface Clip {
  /** Plays once and settles when it ends or is stopped. */
  play(): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): void;
}

export interface Voice {
  load(sentence: string): Promise<Clip>;
  /** Loudness of what the loudspeaker plays, as RMS. */
  level(): number;
}

interface Item {
  readonly sentence: string;
  clip: Promise<Clip> | null;
}

export class Speaker {
  onChange: () => void = () => {};
  /** The sentence being read, or "". */
  sentence = "";
  /** Everything queued and read for the current answer. */
  text = "";
  private readonly voice: Voice;
  private queue: Item[] = [];
  private playing: Clip | null = null;
  private id = "";
  private count = 0;
  private generation = 0;
  private isRunning = false;
  private isPaused = false;

  constructor(voice: Voice) {
    this.voice = voice;
  }

  /** Something is being read or waits to be. */
  get isActive() {
    return this.isRunning || this.queue.length > 0;
  }

  /** Sound leaves the loudspeaker now. */
  get isAudible() {
    return this.playing !== null && !this.isPaused;
  }

  level() {
    return this.isAudible ? this.voice.level() : 0;
  }

  /** Takes the sentences of answer `id` so far; earlier ones are not read twice. */
  read(id: string, sentences: ReadonlyArray<string>) {
    if (id !== this.id) {
      this.drop();
      this.id = id;
      this.count = 0;
    }
    const fresh = sentences.slice(this.count);
    if (fresh.length === 0) return;
    this.count = sentences.length;
    this.text = `${this.text} ${fresh.join(" ")}`.trim();
    this.queue.push(...fresh.map((sentence) => ({ sentence, clip: null })));
    void this.go();
  }

  pause() {
    if (this.isPaused) return;
    this.isPaused = true;
    this.playing?.pause();
  }

  resume() {
    if (!this.isPaused) return;
    this.isPaused = false;
    if (this.playing) this.playing.resume();
    else void this.go();
    this.onChange();
  }

  /** Drops the current answer. Its later sentences are not read either. */
  cancel() {
    this.drop();
    this.count = Number.MAX_SAFE_INTEGER;
    this.onChange();
  }

  private drop() {
    this.generation += 1;
    this.queue = [];
    this.playing?.stop();
    this.playing = null;
    this.isRunning = false;
    this.isPaused = false;
    this.sentence = "";
    this.text = "";
  }

  private prepare(item: Item) {
    if (!item.clip) {
      item.clip = this.voice.load(item.sentence);
      // A failure is dealt with when its turn comes.
      item.clip.catch(() => {});
    }
    return item.clip;
  }

  private async go() {
    if (this.isRunning) {
      const next = this.queue[0];
      if (next) void this.prepare(next);
      return;
    }
    this.isRunning = true;
    const generation = this.generation;
    this.onChange();
    while (!this.isPaused) {
      const item = this.queue[0];
      if (!item) break;
      try {
        const clip = await this.prepare(item);
        if (generation !== this.generation) return;
        // Held back while he talks: it starts when the voice is resumed.
        if (this.isPaused) break;
        this.queue.shift();
        this.playing = clip;
        this.sentence = item.sentence;
        this.onChange();
        const next = this.queue[0];
        if (next) void this.prepare(next);
        await clip.play();
      } catch {
        if (generation !== this.generation) return;
        if (this.queue[0] === item) this.queue.shift();
      }
      if (generation !== this.generation) return;
      this.playing = null;
    }
    this.isRunning = false;
    if (this.queue.length === 0) this.sentence = "";
    this.onChange();
  }
}
