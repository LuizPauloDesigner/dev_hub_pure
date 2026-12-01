import React, { useMemo, useState } from 'react';
import { useApp, MediaCategory, MediaItem, MediaStatus } from '@/contexts/AppContext';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  BookOpen,
  Film,
  Tv,
  Star,
  Plus,
  Edit,
  Trash2,
  Search,
  Calendar,
  CheckCircle2,
  Clock,
  Bookmark,
  XCircle,
  Minus,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const CATEGORY_META: Record<MediaCategory, { label: string; creatorLabel: string; unit: string; step: number; icon: React.ComponentType<{ className?: string }> }> = {
  book: { label: 'Livro', creatorLabel: 'Autor(a)', unit: 'págs', step: 10, icon: BookOpen },
  movie: { label: 'Filme', creatorLabel: 'Diretor(a)', unit: 'min', step: 15, icon: Film },
  series: { label: 'Série', creatorLabel: 'Criador / Showrunner', unit: 'eps', step: 1, icon: Tv },
};

const STATUS_META: Record<MediaStatus, { label: string; badgeClass: string; icon: React.ComponentType<{ className?: string }> }> = {
  completed: {
    label: 'Concluído',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    icon: CheckCircle2,
  },
  in_progress: {
    label: 'Em Andamento',
    badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    icon: Clock,
  },
  planned: {
    label: 'Quero Ver/Ler',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    icon: Bookmark,
  },
  abandoned: {
    label: 'Abandonado',
    badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    icon: XCircle,
  },
};

interface MediaFormState {
  title: string;
  creator: string;
  category: MediaCategory;
  status: MediaStatus;
  progressCurrent: string;
  progressTotal: string;
  rating: number;
  startDate: string;
  endDate: string;
  notes: string;
}

const EMPTY_FORM: MediaFormState = {
  title: '',
  creator: '',
  category: 'book',
  status: 'planned',
  progressCurrent: '0',
  progressTotal: '0',
  rating: 0,
  startDate: '',
  endDate: '',
  notes: '',
};

const formatShortDate = (dateStr?: string) => {
  if (!dateStr) return null;
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
};

export const MediaTracker: React.FC = () => {
  const {
    state: { mediaItems = [] },
    currentProject,
    addMediaItem,
    updateMediaItem,
    deleteMediaItem,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<'all' | MediaCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MediaStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MediaFormState>(EMPTY_FORM);

  const projectItems = useMemo(
    () => (mediaItems || []).filter(item => item.projectId === currentProject),
    [mediaItems, currentProject]
  );

  const summary = useMemo(() => {
    const booksRead = projectItems.filter(i => i.category === 'book' && i.status === 'completed').length;
    const moviesWatched = projectItems.filter(i => i.category === 'movie' && i.status === 'completed').length;
    const seriesCompleted = projectItems.filter(i => i.category === 'series' && i.status === 'completed').length;
    const rated = projectItems.filter(i => i.rating > 0);
    const averageRating = rated.length > 0
      ? rated.reduce((acc, i) => acc + i.rating, 0) / rated.length
      : 0;

    return { booksRead, moviesWatched, seriesCompleted, averageRating, ratedCount: rated.length };
  }, [projectItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projectItems.filter(item => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q) {
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchCreator = (item.creator || '').toLowerCase().includes(q);
        const matchNotes = (item.notes || '').toLowerCase().includes(q);
        if (!matchTitle && !matchCreator && !matchNotes) return false;
      }
      return true;
    });
  }, [projectItems, categoryFilter, statusFilter, searchQuery]);

  const openNewModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setIsDialogOpen(true);
  };

  const openEditModal = (item: MediaItem) => {
    setEditingId(item.id);
    setForm({
      title: item.title,
      creator: item.creator || '',
      category: item.category,
      status: item.status,
      progressCurrent: String(item.progressCurrent ?? 0),
      progressTotal: String(item.progressTotal ?? 0),
      rating: item.rating || 0,
      startDate: item.startDate || '',
      endDate: item.endDate || '',
      notes: item.notes || '',
    });
    setIsDialogOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Informe o título do registro.');
      return;
    }

    const total = Math.max(0, parseInt(form.progressTotal, 10) || 0);
    let current = Math.max(0, parseInt(form.progressCurrent, 10) || 0);
    if (total > 0 && current > total) current = total;
    if (form.status === 'completed' && total > 0 && current < total) {
      current = total;
    }

    const payload = {
      projectId: currentProject,
      title: form.title.trim(),
      creator: form.creator.trim(),
      category: form.category,
      status: form.status,
      progressCurrent: current,
      progressTotal: total,
      rating: form.rating,
      startDate: form.startDate || undefined,
      endDate: form.endDate || undefined,
      notes: form.notes.trim() || undefined,
    };

    if (editingId) {
      updateMediaItem(editingId, payload);
      toast.success('Registro atualizado!');
    } else {
      addMediaItem(payload);
      toast.success('Registro adicionado ao acervo!');
    }

    setIsDialogOpen(false);
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const handleQuickProgress = (item: MediaItem, delta: number) => {
    const nextCurrent = Math.max(
      0,
      item.progressTotal > 0
        ? Math.min(item.progressTotal, item.progressCurrent + delta)
        : item.progressCurrent + delta
    );

    const updates: Partial<MediaItem> = { progressCurrent: nextCurrent };

    if (item.progressTotal > 0 && nextCurrent >= item.progressTotal && item.status !== 'completed') {
      updates.status = 'completed';
      if (!item.endDate) {
        updates.endDate = new Date().toISOString().split('T')[0];
      }
      toast.success(`"${item.title}" marcado como concluído!`);
    } else if (nextCurrent > 0 && item.status === 'planned') {
      updates.status = 'in_progress';
      if (!item.startDate) {
        updates.startDate = new Date().toISOString().split('T')[0];
      }
    }

    updateMediaItem(item.id, updates);
  };

  const handleMarkCompleted = (item: MediaItem) => {
    const today = new Date().toISOString().split('T')[0];
    updateMediaItem(item.id, {
      status: 'completed',
      progressCurrent: item.progressTotal > 0 ? item.progressTotal : item.progressCurrent,
      endDate: item.endDate || today,
    });
    toast.success(`"${item.title}" concluído!`);
  };

  const handleDelete = (item: MediaItem) => {
    deleteMediaItem(item.id);
    toast.success(`"${item.title}" removido do acervo.`);
  };

  const progressLabels = useMemo(() => {
    if (form.category === 'book') {
      return { current: 'Páginas lidas', total: 'Total de páginas' };
    }
    if (form.category === 'series') {
      return { current: 'Episódios assistidos', total: 'Total de episódios' };
    }
    return { current: 'Minutos assistidos', total: 'Duração total (min)' };
  }, [form.category]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-primary" /> Mídia & Leitura
          </h2>
          <p className="text-sm text-muted-foreground">
            Acompanhe livros, filmes e séries que você consumiu, está acompanhando ou pretende ver/ler.
          </p>
        </div>
        <Button variant="outline" size="sm" className="gap-2 self-start sm:self-auto" onClick={openNewModal}>
          <Plus className="w-4 h-4" /> Novo Registro
        </Button>
      </div>

      {/* Resumo no Topo */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Livros Lidos</span>
              <BookOpen className="w-4 h-4 text-primary" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{summary.booksRead}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-xs text-muted-foreground">Concluídos no acervo</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Filmes Assistidos</span>
              <Film className="w-4 h-4 text-blue-400" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{summary.moviesWatched}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-xs text-muted-foreground">Concluídos no acervo</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Séries Concluídas</span>
              <Tv className="w-4 h-4 text-emerald-400" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">{summary.seriesCompleted}</CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-xs text-muted-foreground">Temporadas/séries finalizadas</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Avaliação Média</span>
              <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
            </CardDescription>
            <CardTitle className="text-2xl font-bold">
              {summary.ratedCount > 0 ? summary.averageRating.toFixed(1) : '—'}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-xs text-muted-foreground">
              {summary.ratedCount > 0 ? `Baseado em ${summary.ratedCount} avaliação(ões)` : 'Nenhum item avaliado ainda'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filtros e Busca */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Filtro por Categoria */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-muted-foreground mr-1">Categoria:</span>
              {([
                { id: 'all', label: 'Todos' },
                { id: 'book', label: 'Livros' },
                { id: 'movie', label: 'Filmes' },
                { id: 'series', label: 'Séries' },
              ] as const).map(cat => (
                <Button
                  key={cat.id}
                  type="button"
                  size="sm"
                  variant={categoryFilter === cat.id ? 'default' : 'outline'}
                  className="h-8 text-xs"
                  onClick={() => setCategoryFilter(cat.id)}
                >
                  {cat.label}
                </Button>
              ))}
            </div>

            {/* Busca */}
            <div className="relative w-full lg:w-64">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                placeholder="Buscar título, autor..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          {/* Filtro por Status */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-border/50">
            <span className="text-xs font-medium text-muted-foreground mr-1">Status:</span>
            {([
              { id: 'all', label: 'Todos' },
              { id: 'completed', label: 'Concluído' },
              { id: 'in_progress', label: 'Em Andamento' },
              { id: 'planned', label: 'Quero Ver/Ler' },
              { id: 'abandoned', label: 'Abandonado' },
            ] as const).map(st => (
              <Button
                key={st.id}
                type="button"
                size="sm"
                variant={statusFilter === st.id ? 'secondary' : 'ghost'}
                className={cn(
                  'h-7 text-xs px-2.5 border',
                  statusFilter === st.id ? 'border-primary/40 bg-secondary' : 'border-transparent'
                )}
                onClick={() => setStatusFilter(st.id)}
              >
                {st.label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Grade de Registros */}
      {filteredItems.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg">
          <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-25" />
          <p className="text-sm font-medium">Nenhum registro encontrado.</p>
          <p className="text-xs mt-1 mb-4">
            {projectItems.length === 0
              ? 'Adicione livros, filmes ou séries para começar seu acervo.'
              : 'Tente ajustar os filtros de categoria, status ou busca.'}
          </p>
          {projectItems.length === 0 && (
            <Button variant="outline" size="sm" className="gap-2" onClick={openNewModal}>
              <Plus className="w-4 h-4" /> Novo Registro
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map(item => {
            const catMeta = CATEGORY_META[item.category];
            const statusMeta = STATUS_META[item.status];
            const CatIcon = catMeta.icon;
            const StatusIcon = statusMeta.icon;
            const pct = item.progressTotal > 0
              ? Math.min(100, Math.round((item.progressCurrent / item.progressTotal) * 100))
              : item.status === 'completed'
              ? 100
              : 0;

            return (
              <Card key={item.id} className="flex flex-col justify-between border border-border/60 hover:border-border transition-colors">
                <CardHeader className="pb-3 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline" className="text-[11px] gap-1 font-medium">
                        <CatIcon className="w-3 h-3" />
                        {catMeta.label}
                      </Badge>
                      <Badge variant="outline" className={cn('text-[11px] gap-1 font-medium', statusMeta.badgeClass)}>
                        <StatusIcon className="w-3 h-3" />
                        {statusMeta.label}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditModal(item)} title="Editar">
                        <Edit className="w-3.5 h-3.5 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 hover:text-destructive" onClick={() => handleDelete(item)} title="Excluir">
                        <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>

                  <div>
                    <CardTitle className="text-base leading-snug">{item.title}</CardTitle>
                    {item.creator && (
                      <CardDescription className="text-xs mt-0.5">{item.creator}</CardDescription>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4 pt-0 flex-1">
                  {/* Barra de Progresso + Controles Rápidos */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">Progresso</span>
                      <span className="font-medium tabular-nums">
                        {item.progressTotal > 0
                          ? `${item.progressCurrent} / ${item.progressTotal} ${catMeta.unit} (${pct}%)`
                          : `${item.progressCurrent} ${catMeta.unit}`}
                      </span>
                    </div>
                    <Progress value={pct} className="h-2" />
                    <div className="flex items-center justify-between pt-1 gap-1.5">
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          disabled={item.progressCurrent <= 0}
                          onClick={() => handleQuickProgress(item, -catMeta.step)}
                          title={`-${catMeta.step} ${catMeta.unit}`}
                        >
                          <Minus className="w-3 h-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          disabled={item.progressTotal > 0 && item.progressCurrent >= item.progressTotal}
                          onClick={() => handleQuickProgress(item, catMeta.step)}
                          title={`+${catMeta.step} ${catMeta.unit}`}
                        >
                          +{catMeta.step} {catMeta.unit}
                        </Button>
                      </div>
                      {item.status !== 'completed' && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-[11px] text-emerald-400 hover:text-emerald-300"
                          onClick={() => handleMarkCompleted(item)}
                        >
                          <CheckCircle2 className="w-3 h-3 mr-1" /> Concluir
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Avaliação em Estrelas */}
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">Avaliação</span>
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => updateMediaItem(item.id, { rating: item.rating === star ? 0 : star })}
                          className="p-0.5 hover:scale-110 transition-transform"
                          title={`Avaliar com ${star} estrela(s)`}
                        >
                          <Star
                            className={cn(
                              'w-4 h-4',
                              star <= item.rating
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-muted-foreground/30'
                            )}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Datas */}
                  {(item.startDate || item.endDate) && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
                      {item.startDate && (
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" /> Início: {formatShortDate(item.startDate)}
                        </span>
                      )}
                      {item.endDate && (
                        <span className="flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Conclusão: {formatShortDate(item.endDate)}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Resenha / Anotações */}
                  {item.notes && (
                    <p className="text-xs text-muted-foreground bg-muted/40 border border-border/40 rounded-md p-2.5 line-clamp-3">
                      {item.notes}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSave}>
            <DialogHeader>
              <DialogTitle>{editingId ? 'Editar Registro' : 'Novo Registro em Mídia & Leitura'}</DialogTitle>
              <DialogDescription>
                Registre livros, filmes ou séries com progresso, avaliação e anotações.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="media-title">Título *</Label>
                <Input
                  id="media-title"
                  placeholder="Ex: Clean Architecture, Interestelar, Severance..."
                  value={form.title}
                  onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Categoria</Label>
                  <Select
                    value={form.category}
                    onValueChange={(v: MediaCategory) => setForm(prev => ({ ...prev, category: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="book">Livro</SelectItem>
                      <SelectItem value="movie">Filme</SelectItem>
                      <SelectItem value="series">Série</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Status</Label>
                  <Select
                    value={form.status}
                    onValueChange={(v: MediaStatus) => setForm(prev => ({ ...prev, status: v }))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="planned">Quero Ver/Ler</SelectItem>
                      <SelectItem value="in_progress">Em Andamento</SelectItem>
                      <SelectItem value="completed">Concluído</SelectItem>
                      <SelectItem value="abandoned">Abandonado</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="media-creator">{CATEGORY_META[form.category].creatorLabel}</Label>
                <Input
                  id="media-creator"
                  placeholder="Ex: Robert C. Martin, Christopher Nolan..."
                  value={form.creator}
                  onChange={e => setForm(prev => ({ ...prev, creator: e.target.value }))}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="media-prog-cur">{progressLabels.current}</Label>
                  <Input
                    id="media-prog-cur"
                    type="number"
                    min="0"
                    value={form.progressCurrent}
                    onChange={e => setForm(prev => ({ ...prev, progressCurrent: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="media-prog-tot">{progressLabels.total}</Label>
                  <Input
                    id="media-prog-tot"
                    type="number"
                    min="0"
                    value={form.progressTotal}
                    onChange={e => setForm(prev => ({ ...prev, progressTotal: e.target.value }))}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="media-start">Data de Início</Label>
                  <Input
                    id="media-start"
                    type="date"
                    value={form.startDate}
                    onChange={e => setForm(prev => ({ ...prev, startDate: e.target.value }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="media-end">Data de Conclusão</Label>
                  <Input
                    id="media-end"
                    type="date"
                    value={form.endDate}
                    onChange={e => setForm(prev => ({ ...prev, endDate: e.target.value }))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Avaliação</Label>
                <div className="flex items-center gap-1.5 pt-1">
                  {[1, 2, 3, 4, 5].map(star => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setForm(prev => ({ ...prev, rating: prev.rating === star ? 0 : star }))}
                      className="p-1 rounded hover:bg-muted transition-colors"
                    >
                      <Star
                        className={cn(
                          'w-5 h-5',
                          star <= form.rating
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-muted-foreground/30'
                        )}
                      />
                    </button>
                  ))}
                  <span className="text-xs text-muted-foreground ml-2">
                    {form.rating > 0 ? `${form.rating} de 5 estrelas` : 'Sem avaliação'}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="media-notes">Resenha / Anotações</Label>
                <Textarea
                  id="media-notes"
                  placeholder="Principais aprendizados, impressões ou citações..."
                  rows={3}
                  value={form.notes}
                  onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">
                {editingId ? 'Salvar Alterações' : 'Adicionar Registro'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MediaTracker;
