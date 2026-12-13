import { getSupabaseClient } from './supabaseClient';
import { storageService } from './storageService';
import { toast } from 'sonner';
import type { AppState } from '@/contexts/AppContext';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudSyncSnapshot {
  status: SyncStatus;
  error: string | null;
  isHydrated: boolean;
  isReadingRemote: boolean;
  hasUserMutatedState: boolean;
  lastSyncAt: string | null;
}

const USER_DATA_ARRAY_KEYS: Array<keyof AppState> = [
  'notes',
  'prompts',
  'snippets',
  'cheatsheet',
  'kanban',
  'passwords',
  'bookmarks',
  'diary',
  'contacts',
  'checklists',
  'financialAccounts',
  'financialCategories',
  'financialBudgets',
  'financialTransactions',
  'budgets',
  'serviceCatalog',
  'stockMaterials',
  'techSheets',
  'wikiArticles',
  'assets',
  'activityLogs',
  'boards',
  'boardElements',
  'boardConnections',
  'goals',
  'habits',
  'habitLogs',
  'plannerDays',
  'wheelOfLife',
  'moodPixels',
  'dreamBoard',
  'mediaItems',
  'notionPages',
  'spotifyPlaylists',
];

const SEED_FLASHCARD_IDS = new Set(['fc-1', 'fc-2', 'fc-3', 'fc-4', 'fc-5', 'fc-6']);

/**
 * Checks whether an AppState payload contains no real user data.
 * Ignores default seed flashcards, welcome notification, and default project.
 */
export function isStateEmpty(state: Partial<AppState> | null | undefined): boolean {
  if (!state || typeof state !== 'object') return true;

  for (const key of USER_DATA_ARRAY_KEYS) {
    const val = state[key];
    if (Array.isArray(val) && val.length > 0) {
      return false;
    }
  }

  // Check if user added custom flashcards beyond the 6 initial seed cards
  if (Array.isArray(state.flashcards) && state.flashcards.some(fc => !SEED_FLASHCARD_IDS.has(fc.id))) {
    return false;
  }

  // Check non-empty draft text
  if (typeof state.draft === 'string' && state.draft.trim().length > 0) {
    return false;
  }

  // Check custom projects beyond 'default'
  if (Array.isArray(state.projects) && state.projects.some(p => p.id !== 'default')) {
    return false;
  }

  return true;
}

let isSyncing = false;
let lastSyncTimestamp = 0;

// Hydration & Anti-Wipe State
let isHydrated = false;
let hydratedUserId: string | null = null;
let isReadingRemote = false;
let hasUserMutatedState = false;
let syncStatus: SyncStatus = 'idle';
let lastSyncError: string | null = null;
let inFlightDownload: Promise<boolean> | null = null;
let inFlightDownloadUserId: string | null = null;

type StatusListener = (snapshot: CloudSyncSnapshot) => void;
const statusListeners = new Set<StatusListener>();

function getSnapshot(): CloudSyncSnapshot {
  return {
    status: syncStatus,
    error: lastSyncError,
    isHydrated,
    isReadingRemote,
    hasUserMutatedState,
    lastSyncAt: localStorage.getItem('last_cloud_sync'),
  };
}

function setStatus(nextStatus: SyncStatus, errorMsg: string | null = null) {
  syncStatus = nextStatus;
  lastSyncError = errorMsg;
  const snap = getSnapshot();
  statusListeners.forEach((listener) => {
    try {
      listener(snap);
    } catch (e) {
      console.error('[CloudSync] Status listener error:', e);
    }
  });
}

export const cloudSync = {
  getStatus(): CloudSyncSnapshot {
    return getSnapshot();
  },

  subscribeStatus(listener: StatusListener): () => void {
    statusListeners.add(listener);
    listener(getSnapshot());
    return () => {
      statusListeners.delete(listener);
    };
  },

  isReadyForUserMutation(): boolean {
    return isHydrated && !isReadingRemote;
  },

  canAutoUpload(userId: string): boolean {
    if (!userId || userId === 'local_master_dev') return false;
    return isHydrated && hydratedUserId === userId && !isReadingRemote && hasUserMutatedState;
  },

  markUserMutated(): void {
    if (!isHydrated || isReadingRemote) return;
    hasUserMutatedState = true;
  },

  resetSession(): void {
    isHydrated = false;
    hydratedUserId = null;
    isReadingRemote = false;
    hasUserMutatedState = false;
    inFlightDownload = null;
    inFlightDownloadUserId = null;
    setStatus('idle', null);
  },

  /**
   * Download and restore all data from Supabase cloud into local IndexedDB.
   * MUST complete before any upload/auto-save is allowed for this user.
   */
  async download(userId: string, silent: boolean = false): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase || !userId || userId === 'local_master_dev') return false;

    // Deduplicate concurrent downloads for the same user
    if (inFlightDownload && inFlightDownloadUserId === userId) {
      return inFlightDownload;
    }

    inFlightDownloadUserId = userId;
    inFlightDownload = (async () => {
      isReadingRemote = true;
      // Reset hydration if switching user
      if (hydratedUserId !== userId) {
        isHydrated = false;
        hasUserMutatedState = false;
      }
      setStatus('syncing', null);

      try {
        const { data, error } = await supabase
          .from('user_sync_data')
          .select('data, updated_at')
          .eq('user_id', userId)
          .maybeSingle();

        if (error) {
          console.error('[CloudSync] Erro detalhado ao ler user_sync_data:', {
            message: error.message,
            code: error.code,
            details: error.details,
            hint: error.hint,
          });
          setStatus('error', error.message || 'Erro ao carregar dados da nuvem');
          toast.error(`Erro ao carregar dados da nuvem: ${error.message}`);
          // Keep isHydrated = false so auto-save remains blocked!
          return false;
        }

        if (data && data.data && typeof data.data === 'object' && Object.keys(data.data).length > 0) {
          console.log('[CloudSync] Dados encontrados na nuvem. Restaurando workspace...');
          await storageService.importAll(data.data as AppState);
          localStorage.setItem('last_cloud_sync', data.updated_at || new Date().toISOString());

          // Mark hydrated BEFORE notifying UI so subsequent user edits work,
          // while AppContext protects against remote-reload diffing.
          hydratedUserId = userId;
          isHydrated = true;
          hasUserMutatedState = false;
          isReadingRemote = false;

          storageService.notifyRemoteUpdate();
          setStatus('synced', null);

          if (!silent) toast.success('Dados sincronizados da nuvem com sucesso!');
          return true;
        } else {
          // No record exists yet on Supabase (or empty object).
          // NEVER upload an empty local state here.
          hydratedUserId = userId;
          isHydrated = true;
          isReadingRemote = false;

          const localLoaded = await storageService.loadAll();
          if (!isStateEmpty(localLoaded.state)) {
            console.log('[CloudSync] Nenhum registro remoto encontrado, mas há dados locais reais. Enviando baseline...');
            hasUserMutatedState = true;
            await this.upload(userId, true, { force: true });
          } else {
            console.log('[CloudSync] Nenhum registro remoto e estado local vazio. Nenhuma escrita enviada.');
            hasUserMutatedState = false;
            setStatus('synced', null);
          }
          return true;
        }
      } catch (err: any) {
        console.error('[CloudSync] Falha inesperada no download:', err);
        setStatus('error', err?.message || 'Falha de conexão ao ler nuvem');
        toast.error(`Falha ao conectar com Supabase: ${err?.message || 'Erro desconhecido'}`);
        return false;
      } finally {
        isReadingRemote = false;
        inFlightDownload = null;
        inFlightDownloadUserId = null;
      }
    })();

    return inFlightDownload;
  },

  /**
   * Upload all local data (IndexedDB + Settings) to Supabase cloud.
   * Protected by Hydration Gate and Anti-Wipe Guard.
   */
  async upload(
    userId: string,
    silent: boolean = false,
    options?: { force?: boolean }
  ): Promise<boolean> {
    const supabase = getSupabaseClient();
    if (!supabase || !userId || userId === 'local_master_dev') return false;

    // 1. Hydration Gate: block any write before initial select completes
    if (!isHydrated || hydratedUserId !== userId || isReadingRemote) {
      console.warn('[CloudSync] Upload bloqueado: hidratação inicial ainda não concluída para este usuário.', {
        isHydrated,
        hydratedUserId,
        userId,
        isReadingRemote,
      });
      return false;
    }

    if (isSyncing) return false;
    isSyncing = true;
    setStatus('syncing', null);

    try {
      const loaded = await storageService.loadAll();

      // 2. Anti-Wipe Guard: never overwrite cloud with an empty payload unless user explicitly mutated state
      if (isStateEmpty(loaded.state) && !hasUserMutatedState && !options?.force) {
        console.warn('[CloudSync] Anti-Wipe Guard: payload local vazio sem mutação do usuário. Upsert abortado.');
        setStatus('synced', null);
        return false;
      }

      const payload = {
        user_id: userId,
        data: loaded.state,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('user_sync_data')
        .upsert(payload, { onConflict: 'user_id' });

      if (error) {
        console.error('[CloudSync] Erro detalhado ao gravar em user_sync_data:', {
          message: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint,
        });
        setStatus('error', error.message || 'Erro ao salvar na nuvem');
        toast.error(`Erro ao salvar na nuvem: ${error.message}`);
        return false;
      }

      lastSyncTimestamp = Date.now();
      localStorage.setItem('last_cloud_sync', payload.updated_at);
      setStatus('synced', null);
      if (!silent) toast.success('Dados salvos na nuvem com sucesso!');
      return true;
    } catch (err: any) {
      console.error('[CloudSync] Falha inesperada no upload:', err);
      setStatus('error', err?.message || 'Erro inesperado ao salvar');
      toast.error(`Erro ao salvar na nuvem: ${err?.message || 'Erro desconhecido'}`);
      return false;
    } finally {
      isSyncing = false;
    }
  },

  /**
   * Listen for changes made on other devices (Realtime)
   */
  subscribe(userId: string, onUpdate: () => void) {
    const supabase = getSupabaseClient();
    if (!supabase || !userId || userId === 'local_master_dev') return () => {};

    const channel = supabase
      .channel(`sync-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_sync_data',
          filter: `user_id=eq.${userId}`,
        },
        async (payload) => {
          const serverTime = new Date((payload.new as any)?.updated_at || 0).getTime();
          if (serverTime > lastSyncTimestamp + 2000) {
            console.log('[CloudSync] Atualização detectada de outro dispositivo. Atualizando tela...');
            if ((payload.new as any)?.data) {
              isReadingRemote = true;
              try {
                await storageService.importAll((payload.new as any).data);
                hasUserMutatedState = false;
                storageService.notifyRemoteUpdate();
                onUpdate();
                toast.info('Sua Central foi atualizada com alterações de outro dispositivo.');
              } finally {
                isReadingRemote = false;
              }
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  },
};
