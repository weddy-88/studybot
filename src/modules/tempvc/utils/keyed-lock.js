class KeyedLock {
  constructor() {
    this.pending = new Map();
  }

  async run(key, operation) {
    const previous = this.pending.get(key) ?? Promise.resolve();
    let release;
    const current = new Promise((resolve) => {
      release = resolve;
    });
    this.pending.set(key, current);
    await previous.catch(() => undefined);
    try {
      return await operation();
    } finally {
      release();
      if (this.pending.get(key) === current) this.pending.delete(key);
    }
  }
}

module.exports = { KeyedLock };
