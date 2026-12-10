export type SpotifyMediaType = 'playlist' | 'album' | 'track';

export interface ParsedSpotifyLink {
  type: SpotifyMediaType;
  id: string;
  embedUrl: string;
  openUrl: string;
}

export type ParseSpotifyResult =
  | { ok: true; data: ParsedSpotifyLink }
  | { ok: false; error: string };

const VALID_TYPES = new Set<SpotifyMediaType>(['playlist', 'album', 'track']);
const SPOTIFY_ID_REGEX = /^[A-Za-z0-9]{10,32}$/;

/**
 * Parses and validates Spotify URLs (including /intl-xx/ and /embed/) or URIs (spotify:type:id).
 * Generates a clean dark-theme embed URL without tracking query parameters.
 */
export function parseSpotifyLink(rawInput: string): ParseSpotifyResult {
  const input = rawInput.trim();
  if (!input) {
    return {
      ok: false,
      error: 'Informe uma URL ou URI do Spotify (playlist, álbum ou faixa).',
    };
  }

  let type: string | undefined;
  let id: string | undefined;

  // 1. Spotify URI format: spotify:playlist:37i9dQZF1DXcBWIGoYBM5M
  if (input.toLowerCase().startsWith('spotify:')) {
    const parts = input.split(':').filter(Boolean);
    if (parts.length >= 3) {
      type = parts[1].toLowerCase();
      id = parts[2];
    }
  } else {
    // 2. HTTP/HTTPS URL format
    try {
      const normalized = input.startsWith('http://') || input.startsWith('https://')
        ? input
        : `https://${input}`;
      const url = new URL(normalized);
      const hostname = url.hostname.toLowerCase();

      if (hostname !== 'open.spotify.com' && hostname !== 'play.spotify.com') {
        return {
          ok: false,
          error: 'O link precisa ser do domínio open.spotify.com ou uma URI spotify:...',
        };
      }

      const segments = url.pathname.split('/').filter(Boolean);
      // Strip optional locale prefix (e.g., intl-pt, intl-en) or 'embed'
      const filtered = segments.filter(
        (seg) => !seg.toLowerCase().startsWith('intl-') && seg.toLowerCase() !== 'embed'
      );

      if (filtered.length >= 2) {
        type = filtered[0].toLowerCase();
        id = filtered[1];
      }
    } catch {
      return {
        ok: false,
        error: 'Formato de link inválido. Cole uma URL do Spotify (open.spotify.com/...) ou URI (spotify:...).',
      };
    }
  }

  if (!type || !VALID_TYPES.has(type as SpotifyMediaType)) {
    return {
      ok: false,
      error: 'Tipo não suportado. Use links de playlist, álbum (album) ou faixa (track) do Spotify.',
    };
  }

  if (!id || !SPOTIFY_ID_REGEX.test(id)) {
    return {
      ok: false,
      error: 'Não foi possível identificar um ID válido do Spotify nesse link.',
    };
  }

  const validType = type as SpotifyMediaType;
  return {
    ok: true,
    data: {
      type: validType,
      id,
      embedUrl: `https://open.spotify.com/embed/${validType}/${id}?utm_source=generator&theme=0`,
      openUrl: `https://open.spotify.com/${validType}/${id}`,
    },
  };
}

export function getDefaultSpotifyTitle(type: SpotifyMediaType): string {
  if (type === 'album') return 'Álbum Spotify';
  if (type === 'track') return 'Faixa Spotify';
  return 'Playlist Spotify';
}
