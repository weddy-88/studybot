const { MongoClient } = require("mongodb");

class NativeMongoDatabase {
  constructor(url) {
    this.url = url;
    this.client = new MongoClient(url, { ignoreUndefined: true });
    this.connectPromise = null;
    this.databaseName = databaseNameFromUrl(url);
  }

  async db() {
    await this.connect();
    return this.client.db(this.databaseName);
  }

  async collection(name) {
    return (await this.db()).collection(name);
  }

  async connect() {
    if (!this.connectPromise) this.connectPromise = this.client.connect();
    await this.connectPromise;
    return this.client;
  }

  async close() {
    if (!this.connectPromise) return;
    await this.client.close();
    this.connectPromise = null;
  }
}

function databaseNameFromUrl(url) {
  const parsed = new URL(url);
  const name = decodeURIComponent(parsed.pathname.replace(/^\/+/, "").split("/")[0] ?? "");
  return name || undefined;
}

module.exports = { NativeMongoDatabase, databaseNameFromUrl };
