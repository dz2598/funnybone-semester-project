'use server'

import { createClient } from '@/utils/supabase/server'

type CollectionRow = { id: number; name: string; created_at: string }
type CollectionItemRow = { collection_id: number; caption_id: string }

async function authenticatedDatabase() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || user.is_anonymous) throw new Error('Please sign in to use collections.')
  return { database: supabase as any, user }
}

export async function fetchBookmarkCollectionsAction() {
  const { database, user } = await authenticatedDatabase()
  const [{ data: collections, error: collectionError }, { data: items, error: itemError }] = await Promise.all([
    database.from('bookmark_collections').select('id, name, created_at').eq('user_id', user.id).order('created_at'),
    database.from('bookmark_collection_items').select('collection_id, caption_id').eq('user_id', user.id),
  ])
  if (collectionError) throw collectionError
  if (itemError) throw itemError
  return (collections as CollectionRow[]).map((collection) => ({
    id: collection.id,
    name: collection.name,
    captionIds: (items as CollectionItemRow[]).filter((item) => item.collection_id === collection.id).map((item) => item.caption_id),
  }))
}

export async function createBookmarkCollectionAction(name: string) {
  const cleanName = name.trim()
  if (!cleanName || cleanName.length > 50) throw new Error('Collection names must be 1–50 characters.')
  const { database, user } = await authenticatedDatabase()
  const { data, error } = await database.from('bookmark_collections').insert({ user_id: user.id, name: cleanName }).select('id, name').single()
  if (error) throw error
  return data as { id: number; name: string }
}

export async function addCaptionToCollectionAction(collectionId: number, captionId: string) {
  const { database, user } = await authenticatedDatabase()
  const { error } = await database.from('bookmark_collection_items').upsert({ collection_id: collectionId, caption_id: captionId, user_id: user.id }, { onConflict: 'collection_id,caption_id' })
  if (error) throw error
}

export async function removeCaptionFromCollectionAction(collectionId: number, captionId: string) {
  const { database, user } = await authenticatedDatabase()
  const { error } = await database.from('bookmark_collection_items').delete().eq('collection_id', collectionId).eq('caption_id', captionId).eq('user_id', user.id)
  if (error) throw error
}
