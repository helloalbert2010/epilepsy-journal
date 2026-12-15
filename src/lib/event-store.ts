import type { EventRecord } from "@/lib/events";
import { SAMPLE_EVENTS } from "@/lib/sample-events";

const DATABASE_NAME = "epilepsy-journal";
const EVENTS = "events";
const ATTACHMENTS = "attachments";

function asPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openDatabase() {
  const request = indexedDB.open(DATABASE_NAME, 2);
  request.onupgradeneeded = ({ oldVersion }) => {
    if (oldVersion === 0) {
      request.result.createObjectStore(EVENTS, { keyPath: "id" });
      request.result.createObjectStore(ATTACHMENTS);
    }
    // Version 1 stored only user-created events. Import the fixtures once.
    const events = request.transaction!.objectStore(EVENTS);
    for (const event of SAMPLE_EVENTS) events.add(event);
  };
  return asPromise(request);
}

export const eventStore = {
  async read(): Promise<EventRecord[]> {
    const db = await openDatabase();
    try {
      const events: EventRecord[] = await asPromise(db.transaction(EVENTS).objectStore(EVENTS).getAll());
      return events.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    } finally {
      db.close();
    }
  },
  async photos(id: string): Promise<File[]> {
    const db = await openDatabase();
    try {
      return (await asPromise(db.transaction(ATTACHMENTS).objectStore(ATTACHMENTS).get(id))) ?? [];
    } finally {
      db.close();
    }
  },
  async save(event: EventRecord, files: File[] = []) {
    const db = await openDatabase();
    try {
      const transaction = db.transaction([EVENTS, ATTACHMENTS], "readwrite");
      const completed = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
      });
      transaction.objectStore(EVENTS).add(event);
      if (files.length) transaction.objectStore(ATTACHMENTS).add(files, event.id);
      await completed;
    } finally {
      db.close();
    }
  },
  async delete(id: string) {
    const db = await openDatabase();
    try {
      const transaction = db.transaction([EVENTS, ATTACHMENTS], "readwrite");
      const completed = new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onabort = () => reject(transaction.error);
        transaction.onerror = () => reject(transaction.error);
      });
      transaction.objectStore(EVENTS).delete(id);
      transaction.objectStore(ATTACHMENTS).delete(id);
      await completed;
    } finally {
      db.close();
    }
  },
  async deleteUserRecords() {
    const db = await openDatabase();
    try {
      const transaction = db.transaction([EVENTS, ATTACHMENTS], "readwrite");
      const completed = new Promise<number>((resolve, reject) => {
        transaction.oncomplete = () => resolve(deleted);
        transaction.onabort = () => reject(transaction.error);
        transaction.onerror = () => reject(transaction.error);
      });
      let deleted = 0;
      const request = transaction.objectStore(EVENTS).getAll();
      request.onsuccess = () => {
        for (const event of request.result as EventRecord[]) {
          if (event.isSample) continue;
          transaction.objectStore(EVENTS).delete(event.id);
          transaction.objectStore(ATTACHMENTS).delete(event.id);
          deleted += 1;
        }
      };
      request.onerror = () => transaction.abort();
      return await completed;
    } finally {
      db.close();
    }
  },
};
