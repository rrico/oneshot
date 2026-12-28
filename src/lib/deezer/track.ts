import type { Track } from '@/types';
import { jsonpRequest, DeezerError } from './client';
import { isDeezerErrorDto, toTrack, type DeezerTrackDto } from './types';

export async function deezerFetchTrack(id: number): Promise<Track> {
  const response = await jsonpRequest<DeezerTrackDto>(`/track/${id}`);
  if (isDeezerErrorDto(response)) {
    throw new DeezerError('api', response.error.message ?? `Track ${id} unavailable`);
  }
  return toTrack(response);
}

/**
 * Deezer preview URLs are signed and expire about 15 minutes after the API
 * hands them out, so a track fetched earlier may no longer be playable.
 */
export const PREVIEW_TTL_MS = 15 * 60 * 1000;
/** Refresh a little early so a clip can't expire while a round is in play. */
export const PREVIEW_FRESH_MS = 10 * 60 * 1000;

/** Fetch a track again to get a fresh preview URL. Null if it has no playable preview. */
export async function deezerRefreshTrack(id: number): Promise<Track | null> {
  try {
    const track = await deezerFetchTrack(id);
    return track.previewUrl ? track : null;
  } catch {
    return null;
  }
}
