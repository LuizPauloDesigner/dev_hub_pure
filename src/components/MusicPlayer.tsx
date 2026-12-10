import { Music, Plus, Trash2, Upload, Folder, Play, Pause, Disc3, ListMusic, Radio, ExternalLink, AlertCircle, Minimize2, Maximize2 } from 'lucide-react';
import { Button } from './ui/button';
import { useMusicLibrary } from '@/hooks/useMusicLibrary';
import { useMusicPlayer } from '@/contexts/MusicPlayerContext';
import { useApp, SpotifyPlaylist } from '@/contexts/AppContext';
import { useState, useMemo, useEffect } from 'react';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Badge } from './ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { ScrollArea } from './ui/scroll-area';
import { parseSpotifyLink, getDefaultSpotifyTitle } from '@/utils/spotify';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type PlayerMode = 'spotify' | 'local';

const SPOTIFY_TYPE_META: Record<SpotifyPlaylist['type'], { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  playlist: { label: 'Playlist', icon: ListMusic },
  album: { label: 'Álbum', icon: Disc3 },
  track: { label: 'Faixa', icon: Radio },
};

export const MusicPlayer = () => {
  const {
    playlists,
    tracks,
    isLoading,
    isConnected,
    addTracksToPlaylist,
    createPlaylist,
    removeTrack,
    removePlaylist,
    clearLibrary,
    getTrackUrl
  } = useMusicLibrary();

  const { playTrack, currentTrack, isPlaying, setPlaylist } = useMusicPlayer();
  const { state: { spotifyPlaylists = [] }, addSpotifyPlaylist, removeSpotifyPlaylist } = useApp();

  const [mode, setMode] = useState<PlayerMode>('spotify');

  // Local library state
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [selectedPlaylist, setSelectedPlaylist] = useState<string>('');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);

  // Spotify state
  const [selectedSpotifyId, setSelectedSpotifyId] = useState<string>('');
  const [isSpotifyDialogOpen, setIsSpotifyDialogOpen] = useState(false);
  const [spotifyTitle, setSpotifyTitle] = useState('');
  const [spotifyUrlInput, setSpotifyUrlInput] = useState('');
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const [isCompactEmbed, setIsCompactEmbed] = useState(false);

  // Keep selected Spotify item valid when list changes
  useEffect(() => {
    if (spotifyPlaylists.length > 0 && !spotifyPlaylists.some(p => p.id === selectedSpotifyId)) {
      setSelectedSpotifyId(spotifyPlaylists[0].id);
    }
  }, [spotifyPlaylists, selectedSpotifyId]);

  const activeSpotifyItem = useMemo(() => {
    if (spotifyPlaylists.length === 0) return null;
    return spotifyPlaylists.find(p => p.id === selectedSpotifyId) || spotifyPlaylists[0];
  }, [spotifyPlaylists, selectedSpotifyId]);

  const handleCreatePlaylist = () => {
    if (newPlaylistName.trim()) {
      const playlistId = createPlaylist(newPlaylistName.trim());
      setNewPlaylistName('');
      setIsCreateDialogOpen(false);
      setSelectedPlaylist(playlistId);
    }
  };

  const handleAddTracks = (playlistId: string, event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      addTracksToPlaylist(playlistId, files);
    }
  };

  const handleAddSpotify = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseSpotifyLink(spotifyUrlInput);
    if (!parsed.ok) {
      setSpotifyError(parsed.error);
      return;
    }

    const title = spotifyTitle.trim() || getDefaultSpotifyTitle(parsed.data.type);
    const createdId = addSpotifyPlaylist({
      title,
      type: parsed.data.type,
      spotifyId: parsed.data.id,
      embedUrl: parsed.data.embedUrl,
      originalUrl: parsed.data.openUrl,
    });

    setSelectedSpotifyId(createdId);
    setSpotifyTitle('');
    setSpotifyUrlInput('');
    setSpotifyError(null);
    setIsSpotifyDialogOpen(false);
    toast.success(`"${title}" adicionado à sua lista do Spotify!`);
  };

  const handleRemoveSpotify = (item: SpotifyPlaylist, e: React.MouseEvent) => {
    e.stopPropagation();
    removeSpotifyPlaylist(item.id);
    toast.success(`"${item.title}" removido.`);
  };

  const currentPlaylist = useMemo(() => {
    const pl = selectedPlaylist
      ? playlists.find(p => p.id === selectedPlaylist)
      : playlists[0];

    if (!pl) return null;

    return {
      ...pl,
      resolvedTracks: pl.trackIds.map(id => tracks[id]).filter(Boolean)
    };
  }, [playlists, selectedPlaylist, tracks]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-bold tracking-tight">🎵 Músicas</h1>
          <div className="flex items-center bg-muted/40 p-1 rounded-xl border border-border/50">
            <button
              type="button"
              onClick={() => setMode('spotify')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5',
                mode === 'spotify'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Radio className="h-3.5 w-3.5" /> Spotify
            </button>
            <button
              type="button"
              onClick={() => setMode('local')}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5',
                mode === 'local'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <Folder className="h-3.5 w-3.5" /> Biblioteca Local
            </button>
          </div>
        </div>

        {mode === 'spotify' ? (
          <Dialog
            open={isSpotifyDialogOpen}
            onOpenChange={(open) => {
              setIsSpotifyDialogOpen(open);
              if (!open) setSpotifyError(null);
            }}
          >
            <DialogTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2 border-emerald-500/30 hover:border-emerald-500/60">
                <Plus className="h-4 w-4 text-emerald-400" /> Adicionar do Spotify
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[460px]">
              <form onSubmit={handleAddSpotify}>
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <Radio className="h-5 w-5 text-emerald-400" /> Adicionar Playlist, Álbum ou Faixa
                  </DialogTitle>
                  <DialogDescription>
                    Cole uma URL pública do Spotify (open.spotify.com/...) ou URI (spotify:playlist:...).
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="spotify-title">Nome / Título (opcional)</Label>
                    <Input
                      id="spotify-title"
                      value={spotifyTitle}
                      onChange={(e) => setSpotifyTitle(e.target.value)}
                      placeholder="Ex: Deep Focus, Lo-Fi Coding..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="spotify-url">Link ou URI do Spotify *</Label>
                    <Input
                      id="spotify-url"
                      value={spotifyUrlInput}
                      onChange={(e) => {
                        setSpotifyUrlInput(e.target.value);
                        if (spotifyError) setSpotifyError(null);
                      }}
                      placeholder="https://open.spotify.com/playlist/..."
                      autoFocus
                    />
                    {spotifyError && (
                      <p className="text-xs text-destructive flex items-center gap-1.5 pt-1">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        <span>{spotifyError}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsSpotifyDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" className="bg-emerald-600 hover:bg-emerald-500 text-white">
                    Salvar e Reproduzir
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        ) : (
          isConnected && (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsCreateDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" /> Nova Playlist
              </Button>
              <Button onClick={clearLibrary} variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10">
                <Trash2 className="h-4 w-4 mr-2" /> Limpar Biblioteca
              </Button>
            </div>
          )
        )}
      </div>

      {/* ── MODO SPOTIFY ── */}
      {mode === 'spotify' && (
        <>
          {spotifyPlaylists.length === 0 ? (
            <Card className="bg-card/50 backdrop-blur-sm border-border/60">
              <CardContent className="py-16 text-center max-w-lg mx-auto">
                <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/20 mb-5">
                  <Radio className="h-8 w-8 text-emerald-400" />
                </div>
                <h2 className="text-xl font-bold mb-2">Player Oficial do Spotify</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  Salve suas playlists, álbuns ou faixas favoritas do Spotify para ouvir direto na Central, sincronizado com sua conta.
                </p>
                <Button
                  onClick={() => setIsSpotifyDialogOpen(true)}
                  className="bg-emerald-600 hover:bg-emerald-500 text-white gap-2"
                >
                  <Plus className="h-4 w-4" /> Adicionar Primeira Playlist
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-6 md:grid-cols-[280px_1fr]">
              {/* Lista de Playlists Salvas */}
              <Card className="bg-card/50 backdrop-blur-sm border-border/60">
                <CardHeader className="p-4 border-b border-border/50 flex flex-row items-center justify-between">
                  <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">
                    Salvos no Spotify ({spotifyPlaylists.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-2">
                  <ScrollArea className="h-[380px]">
                    <div className="space-y-1">
                      {spotifyPlaylists.map((item) => {
                        const meta = SPOTIFY_TYPE_META[item.type] || SPOTIFY_TYPE_META.playlist;
                        const TypeIcon = meta.icon;
                        const isActive = activeSpotifyItem?.id === item.id;

                        return (
                          <div
                            key={item.id}
                            onClick={() => setSelectedSpotifyId(item.id)}
                            className={cn(
                              'w-full text-left px-3 py-2.5 rounded-lg text-sm transition-all flex items-center gap-2.5 cursor-pointer group',
                              isActive
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'hover:bg-muted/60 border border-transparent'
                            )}
                          >
                            <TypeIcon className="h-4 w-4 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="truncate font-medium text-sm">{item.title}</p>
                              <p className="text-[10px] text-muted-foreground">{meta.label}</p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive shrink-0"
                              onClick={(e) => handleRemoveSpotify(item, e)}
                              title="Remover"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>

              {/* Embed Oficial do Spotify */}
              <Card className="bg-card/50 backdrop-blur-sm border-border/60 shadow-xl">
                <CardHeader className="p-5 border-b border-border/50 flex flex-row items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                        {SPOTIFY_TYPE_META[activeSpotifyItem?.type || 'playlist'].label}
                      </Badge>
                    </div>
                    <CardTitle className="text-xl truncate">{activeSpotifyItem?.title}</CardTitle>
                  </div>
                  {activeSpotifyItem && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      {activeSpotifyItem.type !== 'track' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1.5"
                          onClick={() => setIsCompactEmbed(!isCompactEmbed)}
                          title={isCompactEmbed ? 'Expandir player' : 'Modo compacto'}
                        >
                          {isCompactEmbed ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
                          <span className="hidden sm:inline">{isCompactEmbed ? 'Expandir' : 'Compacto'}</span>
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        asChild
                        title="Abrir no Spotify"
                      >
                        <a href={activeSpotifyItem.originalUrl} target="_blank" rel="noreferrer">
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      </Button>
                    </div>
                  )}
                </CardHeader>
                <CardContent className="p-5">
                  {activeSpotifyItem && (
                    <iframe
                      key={activeSpotifyItem.id}
                      src={activeSpotifyItem.embedUrl}
                      width="100%"
                      height={isCompactEmbed || activeSpotifyItem.type === 'track' ? '152' : '352'}
                      frameBorder="0"
                      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                      loading="lazy"
                      style={{ borderRadius: '12px' }}
                      title={activeSpotifyItem.title}
                    />
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      {/* ── MODO BIBLIOTECA LOCAL (ORIGINAL PRESERVADO) ── */}
      {mode === 'local' && (
        <>
          {isLoading ? (
            <div className="flex items-center justify-center h-[calc(100vh-14rem)]">
              <div className="text-center">
                <Music className="h-16 w-16 animate-pulse text-primary mx-auto mb-4" />
                <p className="text-muted-foreground">Iniciando biblioteca...</p>
              </div>
            </div>
          ) : !isConnected ? (
            <div className="flex items-center justify-center h-[calc(100vh-14rem)]">
              <div className="text-center max-w-2xl px-4">
                <Music className="h-24 w-24 text-muted-foreground/20 mb-6 mx-auto" />
                <h2 className="text-2xl font-bold mb-3">Biblioteca de Músicas</h2>
                <p className="text-muted-foreground mb-2 max-w-md mx-auto">
                  Sua música, totalmente privada e persistente em seu navegador.
                </p>
                <p className="text-sm text-muted-foreground mb-6 max-w-md mx-auto">
                  Sua biblioteca é salva localmente (IndexedDB). Não usamos nuvem para seus arquivos de áudio por privacidade e performance.
                </p>
                <Button
                  size="lg"
                  className="px-8 shadow-lg shadow-primary/20 transition-all hover:scale-105 active:scale-95"
                  onClick={() => setIsCreateDialogOpen(true)}
                >
                  <Plus className="h-5 w-5 mr-2" />
                  Criar Primeira Playlist
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-[280px_1fr]">
              <Card className="bg-card/50 backdrop-blur-sm">
                <CardHeader className="p-4 border-b">
                  <CardTitle className="text-xs uppercase tracking-widest text-muted-foreground">Suas Playlists</CardTitle>
                </CardHeader>
                <CardContent className="p-2">
                  <ScrollArea className="h-[calc(100vh-20rem)]">
                    <div className="space-y-1">
                      {playlists.map((playlist) => (
                        <button
                          key={playlist.id}
                          onClick={() => setSelectedPlaylist(playlist.id)}
                          className={`w-full text-left px-4 py-3 rounded-lg text-sm transition-all flex items-center gap-3 ${(selectedPlaylist === playlist.id || (!selectedPlaylist && playlist === playlists[0]))
                              ? 'bg-primary text-primary-foreground shadow-md'
                              : 'hover:bg-muted'
                            }`}
                        >
                          <Folder className="h-4 w-4 shrink-0" />
                          <span className="flex-1 truncate font-medium">{playlist.name}</span>
                          <span className="text-[10px] tabular-nums opacity-60 bg-background/20 px-1.5 py-0.5 rounded-full">
                            {playlist.trackIds.length}
                          </span>
                        </button>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>

              <Card className="bg-card/50 backdrop-blur-sm border-none shadow-xl">
                <CardHeader className="p-6 border-b bg-muted/20">
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-2xl">{currentPlaylist?.name}</CardTitle>
                      <p className="text-sm text-muted-foreground mt-1">
                        {currentPlaylist?.trackIds.length || 0} música(s) salva(s)
                      </p>
                    </div>
                    {currentPlaylist && (
                      <div className="flex gap-2">
                        <Label htmlFor={`upload-${currentPlaylist.id}`} className="cursor-pointer">
                          <Button variant="secondary" size="sm" asChild>
                            <span><Upload className="h-4 w-4 mr-2" /> Importar</span>
                          </Button>
                          <Input
                            id={`upload-${currentPlaylist.id}`}
                            type="file"
                            accept="audio/*"
                            multiple
                            className="hidden"
                            onChange={(e) => handleAddTracks(currentPlaylist.id, e)}
                          />
                        </Label>
                        <Button variant="ghost" size="sm" onClick={() => removePlaylist(currentPlaylist.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-4">
                  {currentPlaylist && currentPlaylist.resolvedTracks.length > 0 ? (
                    <ScrollArea className="h-[calc(100vh-22rem)] px-2">
                      <div className="space-y-2">
                        {currentPlaylist.resolvedTracks.map((track) => {
                          const isCurrentTrack = currentTrack?.id === track.id;
                          const isTrackPlaying = isCurrentTrack && isPlaying;

                          return (
                            <div
                              key={track.id}
                              className={`flex items-center gap-4 p-3 rounded-xl border transition-all group ${isCurrentTrack ? 'bg-primary/5 border-primary/20' : 'hover:bg-muted/50 border-transparent'
                                }`}
                            >
                              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg shadow-sm border bg-muted">
                                {track.artwork ? (
                                  <img src={track.artwork} alt="" className="h-full w-full object-cover" />
                                ) : (
                                  <Music className="h-full w-full p-3 text-muted-foreground/40" />
                                )}
                                <Button
                                  variant="primary"
                                  size="icon"
                                  className={`absolute inset-0 h-full w-full p-0 bg-primary/80 backdrop-blur-sm transition-opacity ${isCurrentTrack ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                                    }`}
                                  onClick={() => {
                                    setPlaylist(currentPlaylist.resolvedTracks);
                                    playTrack(track, getTrackUrl);
                                  }}
                                >
                                  {isTrackPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                                </Button>
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className={`font-semibold truncate ${isCurrentTrack ? 'text-primary' : ''}`}>
                                  {track.title}
                                </p>
                                <p className="text-xs text-muted-foreground truncate font-medium">
                                  {track.artist} <span className="mx-1 opacity-50">•</span> {track.album}
                                </p>
                              </div>
                              <div className="flex items-center gap-4">
                                <span className="text-[10px] uppercase font-bold text-muted-foreground/30 opacity-0 group-hover:opacity-100 transition-opacity">
                                  {track.name.split('.').pop()}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground/40 hover:text-destructive opacity-0 group-hover:opacity-100 transition-all"
                                  onClick={() => removeTrack(currentPlaylist.id, track.id)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </ScrollArea>
                  ) : (
                    <div className="text-center py-20">
                      <div className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-muted/30 mb-6">
                        <Music className="h-10 w-10 text-muted-foreground/20" />
                      </div>
                      <h3 className="text-lg font-medium">Sua playlist está vazia</h3>
                      <p className="text-sm text-muted-foreground mb-8">Arraste seus arquivos para começar</p>
                      <Label htmlFor={`upload-${currentPlaylist?.id}-empty`} className="cursor-pointer">
                        <Button variant="outline" className="px-10 border-dashed border-2" asChild>
                          <span><Upload className="h-4 w-4 mr-2" /> Adicionar Músicas</span>
                        </Button>
                        <Input
                          id={`upload-${currentPlaylist?.id}-empty`}
                          type="file"
                          accept="audio/*"
                          multiple
                          className="hidden"
                          onChange={(e) => currentPlaylist && handleAddTracks(currentPlaylist.id, e)}
                        />
                      </Label>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}

      {/* Modal Criar Playlist Local */}
      <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova Playlist Local</DialogTitle>
            <DialogDescription>Dê um nome para sua coleção</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label htmlFor="playlist-name">Nome da Playlist</Label>
              <Input
                id="playlist-name"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Ex: Coding Mood, LoFi, Rock..."
                autoFocus
              />
            </div>
            <Button onClick={handleCreatePlaylist} className="w-full">Criar</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Footer Status */}
      <div className="bg-gradient-to-r from-muted/50 via-card to-muted/50 rounded-2xl border p-4 px-8 flex flex-wrap items-center justify-center gap-8 text-sm text-muted-foreground font-medium">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-emerald-400 opacity-80" />
          <span>{spotifyPlaylists.length} Spotify Salvos</span>
        </div>
        <div className="flex items-center gap-2">
          <Folder className="h-4 w-4 text-primary opacity-60" />
          <span>{playlists.length} Playlists Locais</span>
        </div>
        <div className="flex items-center gap-2">
          <Music className="h-4 w-4 text-primary opacity-60" />
          <span>{Object.keys(tracks).length} Músicas Locais</span>
        </div>
      </div>
    </div>
  );
};
