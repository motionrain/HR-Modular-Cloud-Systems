import crypto from 'crypto';
import { getDb } from '@/lib/db';
import { ChatCategory } from '@/types';

export const CHAT_CATEGORIES_DOC_ID = 'chat_categories';

interface StoredChatCategoriesDoc {
  _id: 'chat_categories';
  categories: ChatCategory[];
  updatedAt: string;
  updatedBy?: string | null;
}

export async function getChatCategories(): Promise<ChatCategory[]> {
  try {
    const db = await getDb();
    const col = db.collection<StoredChatCategoriesDoc>('system_settings');
    const doc = await col.findOne({ _id: CHAT_CATEGORIES_DOC_ID });
    if (!doc || !Array.isArray(doc.categories)) return [];
    return [...doc.categories].sort((a, b) => a.order - b.order);
  } catch (err) {
    console.error('getChatCategories error:', err);
    return [];
  }
}

async function persistCategories(
  categories: ChatCategory[],
  actorName: string
): Promise<ChatCategory[]> {
  const normalized = categories.map((c, idx) => ({
    ...c,
    order: idx,
  }));
  const db = await getDb();
  const col = db.collection<StoredChatCategoriesDoc>('system_settings');
  await col.updateOne(
    { _id: CHAT_CATEGORIES_DOC_ID },
    {
      $set: {
        categories: normalized,
        updatedAt: new Date().toISOString(),
        updatedBy: actorName,
      },
    },
    { upsert: true }
  );
  return normalized;
}

export async function createChatCategory(
  name: string,
  actorName: string
): Promise<{ category: ChatCategory; categories: ChatCategory[] }> {
  const existing = await getChatCategories();
  const cleanName = name.trim().slice(0, 48);
  const dup = existing.find((c) => c.name.toLowerCase() === cleanName.toLowerCase());
  if (dup) {
    throw new Error(`Die Kategorie „${cleanName}“ existiert bereits.`);
  }
  const newCat: ChatCategory = {
    id: crypto.randomUUID(),
    name: cleanName,
    order: existing.length,
    createdAt: new Date().toISOString(),
  };
  const updated = await persistCategories([...existing, newCat], actorName);
  return { category: newCat, categories: updated };
}

export async function renameChatCategory(
  id: string,
  name: string,
  actorName: string
): Promise<ChatCategory[]> {
  const existing = await getChatCategories();
  const cleanName = name.trim().slice(0, 48);
  const target = existing.find((c) => c.id === id);
  if (!target) {
    throw new Error('Kategorie nicht gefunden.');
  }
  const dup = existing.find(
    (c) => c.id !== id && c.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (dup) {
    throw new Error(`Eine Kategorie mit dem Namen „${cleanName}“ existiert bereits.`);
  }
  const next = existing.map((c) => (c.id === id ? { ...c, name: cleanName } : c));
  return persistCategories(next, actorName);
}

export async function reorderChatCategories(
  orderedIds: string[],
  actorName: string
): Promise<ChatCategory[]> {
  const existing = await getChatCategories();
  const byId = new Map(existing.map((c) => [c.id, c]));
  const ordered: ChatCategory[] = [];
  for (const id of orderedIds) {
    const item = byId.get(id);
    if (item) {
      ordered.push(item);
      byId.delete(id);
    }
  }
  for (const rest of byId.values()) {
    ordered.push(rest);
  }
  return persistCategories(ordered, actorName);
}

export async function deleteChatCategory(
  id: string,
  actorName: string
): Promise<ChatCategory[]> {
  const existing = await getChatCategories();
  const next = existing.filter((c) => c.id !== id);
  return persistCategories(next, actorName);
}
