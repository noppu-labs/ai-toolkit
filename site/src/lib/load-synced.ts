import { type CollectionEntry, getCollection } from "astro:content";
import lockJson from "../../synced-lock.json";
import { joinSyncedPlugins, type SyncedPlugin } from "./synced.ts";
import { lockSchema } from "./synced-lock.ts";

export type SyncedPage = CollectionEntry<"synced">["data"];

const MIN_IMAGE_WIDTH = 1200;
const MIN_IMAGE_HEIGHT = 600;

export async function loadSyncedPlugins(): Promise<SyncedPlugin<SyncedPage>[]> {
  const entries = await getCollection("synced");
  const plugins = joinSyncedPlugins(entries, lockSchema.parse(lockJson));
  for (const { name, page } of plugins) {
    const { width, height } = page.image.src;
    if (width < MIN_IMAGE_WIDTH || height < MIN_IMAGE_HEIGHT) {
      throw new Error(`${name}: image.src must be at least 1200 × 600`);
    }
  }
  return plugins;
}
