import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { BlobNotFoundError, BlobPreconditionFailedError, get, head, put } from "@vercel/blob";
import { SqliteWorkspaceDb } from "./db.ts";
import { DomainError } from "../shared/domainEngine.ts";
import type { WorkspaceSnapshot } from "../shared/types.ts";

const databaseFile = "database/hr-v1.sqlite";

export class CloudDatabase {
  async readSnapshot() {
    return this.withDatabase((db) => db.readSnapshot(), false);
  }

  async mutate<T>(fn: (snap: WorkspaceSnapshot) => T) {
    return this.withDatabase((db) => db.mutate(fn), true);
  }

  resetToSeed(): never {
    throw new DomainError("ฐานข้อมูลจริงปิดการรีเซ็ต", 403);
  }

  private async withDatabase<T>(
    action: (db: SqliteWorkspaceDb) => T,
    write: boolean,
  ): Promise<T> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const directory = await mkdtemp(path.join(os.tmpdir(), "siamnext-"));
      const filename = path.join(directory, "hr.sqlite");
      try {
        // Use the storage API's object ETag, before reading the file, for compare-and-swap.
        const metadata = write ? await head(databaseFile).catch(error => {
          if (error instanceof BlobNotFoundError) return null;
          throw error;
        }) : null;
        const current = await get(databaseFile, {
          access: "private",
          useCache: false,
        });
        if (write && !!metadata !== !!current) continue;
        if (current && current.statusCode !== 200)
          throw new Error("Database read failed");
        if (current)
          await writeFile(
            filename,
            new Uint8Array(await new Response(current.stream).arrayBuffer()),
          );
        const db = new SqliteWorkspaceDb(filename, true);
        let result: T;
        try {
          result = action(db);
        } finally {
          db.close();
        }
        if (write || !current) {
          try {
            await put(databaseFile, await readFile(filename), {
              access: "private",
              addRandomSuffix: false,
              allowOverwrite: !!current,
              ifMatch: metadata?.etag,
            });
          } catch (error) {
            console.warn('Private database write', {attempt, errorType:error instanceof Error?error.name:'unknown', metadataTag:metadata?.etag, readTag:current?.blob.etag});
            if (
              error instanceof BlobPreconditionFailedError ||
              (!current &&
                (await get(databaseFile, {
                  access: "private",
                  useCache: false,
                })))
            )
              continue;
            throw error;
          }
        }
        return result;
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }
    throw new DomainError("มีการบันทึกพร้อมกัน กรุณาลองอีกครั้ง", 409);
  }
}
