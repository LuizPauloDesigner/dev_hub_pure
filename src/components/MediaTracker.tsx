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
  LayoutGrid,
  List,
  Image as ImageIcon,
  Upload,
  X,
  Eye,
  Tag,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const CATEGORY_META: Record<MediaCategory, { label: string; creatorLabel: string; unit: string; step: number; icon: React.ComponentType<{ className?: string }> }> = {
  book: { label: 'Livro', creatorLabel: 'Autor(a) / Editora', unit: 'págs', step: 10, icon: BookOpen },
  movie: { label: 'Filme', creatorLabel: 'Diretor(a) / Estúdio', unit: 'min', step: 15, icon: Film },
  series: { label: 'Série', creatorLabel: 'Criador / Estúdio', unit: 'eps', step: 1, icon: Tv },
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

const SUBCATEGORY_SUGGESTIONS = [
  'Anime',
  'Mangá',
  'Ficção Científica',
  'Fantasia',
  'Suspense',
  'Programação / Técnico',
  'Drama',
  'Ação',
  'Documentário',
  'Biografia',
  'Terror',
  'Comédia',
];

interface MediaFormState {
  title: string;
  creator: string;
  category: MediaCategory;
  subcategory: string;
  coverUrl: string;
  yearOrSeason: string;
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
  subcategory: '',
  coverUrl: '',
  yearOrSeason: '',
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

interface MediaCoverProps {
  coverUrl?: string;
  title: string;
  category: MediaCategory;
  className?: string;
  iconClassName?: string;
}

const MediaCover: React.FC<MediaCoverProps> = ({ coverUrl, title, category, className, iconClassName }) => {
  const [hasError, setHasError] = useState(false);
  const CatIcon = CATEGORY_META[category].icon;

  if (!coverUrl || hasError) {
    return (
      <div className={cn('bg-muted/30 border border-border/50 flex items-center justify-center text-muted-foreground/50', className)}>
        <CatIcon className={cn('w-7 h-7', iconClassName)} />
      </div>
    );
  }

  return (
    <div className={cn('bg-muted/20 overflow-hidden border border-border/40', className)}>
      <img
        src={coverUrl}
        alt={`Capa de ${title}`}
        className="w-full h-full object-cover"
        loading="lazy"
        onError={() => setHasError(true)}
      />
    </div>
  );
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
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MediaStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<MediaFormState>(EMPTY_FORM);
  const [detailItem, setDetailItem] = useState<MediaItem | null>(null);

  const projectItems = useMemo(
    () => (mediaItems || []).filter(item => item.projectId === currentProject),
    [mediaItems, currentProject]
  );

  const availableSubcategories = useMemo(() => {
    const set = new Set<string>();
    projectItems.forEach(item => {
      if (item.subcategory && item.subcategory.trim()) {
        set.add(item.subcategory.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [projectItems]);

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
      if (subcategoryFilter !== 'all' && (item.subcategory || '').trim() !== subcategoryFilter) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (q) {
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchCreator = (item.creator || '').toLowerCase().includes(q);
        const matchSub = (item.subcategory || '').toLowerCase().includes(q);
        const matchNotes = (item.notes || '').toLowerCase().includes(q);
        if (!matchTitle && !matchCreator && !matchSub && !matchNotes) return false;
      }
      return true;
    });
  }, [projectItems, categoryFilter, subcategoryFilter, statusFilter, searchQuery]);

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
      subcategory: item.subcategory || '',
      coverUrl: item.coverUrl || '',
      yearOrSeason: item.yearOrSeason || '',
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

  const handleCoverFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm(prev => ({ ...prev, coverUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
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
      subcategory: form.subcategory.trim() || undefined,
      coverUrl: form.coverUrl.trim() || undefined,
      yearOrSeason: form.yearOrSeason.trim() || undefined,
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
    if (detailItem?.id === item.id) {
      setDetailItem(null);
    }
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

      {/* Filtros, Busca e Modo de Visualização */}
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

            {/* Subcategoria, Busca e Alternância Grade/Lista */}
            <div className="flex flex-wrap items-center gap-2">
              {availableSubcategories.length > 0 && (
                <Select value={subcategoryFilter} onValueChange={setSubcategoryFilter}>
                  <SelectTrigger className="h-8 w-[160px] text-xs">
                    <SelectValue placeholder="Subcategoria" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas subcategorias</SelectItem>
                    {availableSubcategories.map(sub => (
                      <SelectItem key={sub} value={sub}>
                        {sub}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <div className="relative w-full sm:w-56">
                <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  placeholder="Buscar título, autor, tag..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="h-8 pl-8 text-xs"
                />
              </div>

              <div className="flex items-center border border-border/60 rounded-md p-0.5 bg-muted/20">
                <Button
                  type="button"
                  size="icon"
                  variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                  className="h-7 w-7"
                  onClick={() => setViewMode('grid')}
                  title="Visualização em Grade"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                  className="h-7 w-7"
                  onClick={() => setViewMode('list')}
                  title="Visualização em Lista"
                >
                  <List className="w-3.5 h-3.5" />
                </Button>
              </div>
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

      {/* Lista / Grade de Registros */}
      {filteredItems.length === 0 ? (
        <div className="text-center py-12 text-muted-foreground border border-dashed rounded-lg">
          <BookOpen className="w-10 h-10 mx-auto mb-3 opacity-25" />
          <p className="text-sm font-medium">Nenhum registro encontrado.</p>
          <p className="text-xs mt-1 mb-4">
            {projectItems.length === 0
              ? 'Adicione livros, filmes ou séries para começar seu acervo.'
              : 'Tente ajustar os filtros de categoria, subcategoria, status ou busca.'}
          </p>
          {projectItems.length === 0 && (
            <Button variant="outline" size="sm" className="gap-2" onClick={openNewModal}>
              <Plus className="w-4 h-4" /> Novo Registro
            </Button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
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
              <Card key={item.id} className="flex flex-col justify-between border border-border/60 hover:border-border transition-colors overflow-hidden">
                <div>
                  {item.coverUrl && (
                    <div className="relative h-36 w-full bg-muted/20 border-b border-border/50">
                      <MediaCover
                        coverUrl={item.coverUrl}
                        title={item.title}
                        category={item.category}
                        className="w-full h-full border-0"
                      />
                    </div>
                  )}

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
                        {item.subcategory && (
                          <Badge variant="secondary" className="text-[11px] font-normal">
                            {item.subcategory}
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDetailItem(item)} title="Ver detalhes">
                          <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditModal(item)} title="Editar">
                          <Edit className="w-3.5 h-3.5 text-muted-foreground" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 hover:text-destructive" onClick={() => handleDelete(item)} title="Excluir">
                          <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                        </Button>
                      </div>
                    </div>

                    <div>
                      <CardTitle
                        className="text-base leading-snug line-clamp-2 cursor-pointer hover:text-primary transition-colors"
                        onClick={() => setDetailItem(item)}
                      >
                        {item.title}
                      </CardTitle>
                      {(item.creator || item.yearOrSeason) && (
                        <CardDescription className="text-xs mt-0.5 line-clamp-1">
                          {[item.creator, item.yearOrSeason].filter(Boolean).join(' • ')}
                        </CardDescription>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3 pb-3">
                    {/* Progresso */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Progresso</span>
                        <span className="font-medium tabular-nums">
                          {item.progressTotal > 0
                            ? `${item.progressCurrent} / ${item.progressTotal} ${catMeta.unit} (${pct}%)`
                            : item.progressCurrent > 0
                            ? `${item.progressCurrent} ${catMeta.unit}`
                            : `${pct}%`}
                        </span>
                      </div>
                      <Progress value={pct} className="h-1.5" />
                    </div>

                    {/* Avaliação em Estrelas */}
                    <div className="flex items-center justify-between">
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
                                'w-3.5 h-3.5',
                                star <= item.rating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground/30'
                              )}
                            />
                          </button>
                        ))}
                      </div>

                      {(item.startDate || item.endDate) && (
                        <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {item.endDate
                            ? `Fim: ${formatShortDate(item.endDate)}`
                            : `Início: ${formatShortDate(item.startDate)}`}
                        </span>
                      )}
                    </div>

                    {/* Anotações */}
                    {item.notes && (
                      <p
                        className="text-xs text-muted-foreground bg-muted/40 rounded-md p-2.5 line-clamp-2 border border-border/40 cursor-pointer hover:border-border transition-colors"
                        onClick={() => setDetailItem(item)}
                      >
                        {item.notes}
                      </p>
                    )}
                  </CardContent>
                </div>

                <CardFooter className="pt-2 pb-3 border-t border-border/50 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="h-7 w-7"
                      onClick={() => handleQuickProgress(item, -catMeta.step)}
                      disabled={item.progressCurrent <= 0}
                      title={`-${catMeta.step} ${catMeta.unit}`}
                    >
                      <Minus className="w-3 h-3" />
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs gap-1"
                      onClick={() => handleQuickProgress(item, catMeta.step)}
                      disabled={item.progressTotal > 0 && item.progressCurrent >= item.progressTotal}
                      title={`+${catMeta.step} ${catMeta.unit}`}
                    >
                      <Plus className="w-3 h-3" />
                      {catMeta.step} {catMeta.unit}
                    </Button>
                  </div>

                  {item.status !== 'completed' && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="h-7 px-2.5 text-xs gap-1"
                      onClick={() => handleMarkCompleted(item)}
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Concluir
                    </Button>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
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
              <Card key={item.id} className="border border-border/60 hover:border-border transition-colors">
                <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <MediaCover
                      coverUrl={item.coverUrl}
                      title={item.title}
                      category={item.category}
                      className="w-12 h-16 rounded-md shrink-0"
                      iconClassName="w-5 h-5"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px] gap-1 px-1.5 py-0">
                          <CatIcon className="w-2.5 h-2.5" />
                          {catMeta.label}
                        </Badge>
                        <Badge variant="outline" className={cn('text-[10px] gap-1 px-1.5 py-0', statusMeta.badgeClass)}>
                          <StatusIcon className="w-2.5 h-2.5" />
                          {statusMeta.label}
                        </Badge>
                        {item.subcategory && (
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-normal">
                            {item.subcategory}
                          </Badge>
                        )}
                      </div>
                      <h3
                        className="text-sm font-semibold truncate cursor-pointer hover:text-primary transition-colors"
                        onClick={() => setDetailItem(item)}
                      >
                        {item.title}
                      </h3>
                      <p className="text-xs text-muted-foreground truncate">
                        {[item.creator, item.yearOrSeason].filter(Boolean).join(' • ') || 'Sem autor/estúdio'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 shrink-0">
                    <div className="w-28 space-y-1">
                      <div className="flex justify-between text-[11px] tabular-nums">
                        <span className="text-muted-foreground">Progresso</span>
                        <span>{pct}%</span>
                      </div>
                      <Progress value={pct} className="h-1.5" />
                    </div>

                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => updateMediaItem(item.id, { rating: item.rating === star ? 0 : star })}
                          className="p-0.5"
                        >
                          <Star
                            className={cn(
                              'w-3 h-3',
                              star <= item.rating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground/30'
                            )}
                          />
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDetailItem(item)} title="Ver detalhes">
                        <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEditModal(item)} title="Editar">
                        <Edit className="w-3.5 h-3.5 text-muted-foreground" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 hover:text-destructive" onClick={() => handleDelete(item)} title="Excluir">
                        <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal de Cadastro / Edição */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Registro' : 'Novo Registro de Mídia / Leitura'}</DialogTitle>
            <DialogDescription>
              Adicione os detalhes do livro, filme ou série para acompanhar seu progresso.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <Label htmlFor="media-title">Título *</Label>
              <Input
                id="media-title"
                placeholder="Ex: Clean Code, Interestelar, Severance..."
                value={form.title}
                onChange={e => setForm(prev => ({ ...prev, title: e.target.value }))}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="media-creator">{CATEGORY_META[form.category].creatorLabel}</Label>
                <Input
                  id="media-creator"
                  placeholder="Ex: Robert C. Martin, Christopher Nolan..."
                  value={form.creator}
                  onChange={e => setForm(prev => ({ ...prev, creator: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="media-year">Ano / Temporada</Label>
                <Input
                  id="media-year"
                  placeholder="Ex: 2024, T2, 2008..."
                  value={form.yearOrSeason}
                  onChange={e => setForm(prev => ({ ...prev, yearOrSeason: e.target.value }))}
                />
              </div>
            </div>

            {/* Subcategoria / Gênero / Tag */}
            <div className="space-y-1.5">
              <Label htmlFor="media-subcategory" className="flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-muted-foreground" /> Subcategoria / Gênero / Tag
              </Label>
              <Input
                id="media-subcategory"
                list="media-subcategory-suggestions"
                placeholder="Ex: Anime, Ficção Científica, Programação / Técnico..."
                value={form.subcategory}
                onChange={e => setForm(prev => ({ ...prev, subcategory: e.target.value }))}
              />
              <datalist id="media-subcategory-suggestions">
                {SUBCATEGORY_SUGGESTIONS.map(sub => (
                  <option key={sub} value={sub} />
                ))}
              </datalist>
            </div>

            {/* Imagem / Capa */}
            <div className="space-y-1.5">
              <Label htmlFor="media-cover" className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-muted-foreground" /> Imagem / Capa (URL ou Upload opcional)
              </Label>
              <div className="flex items-center gap-2">
                <Input
                  id="media-cover"
                  placeholder="https://exemplo.com/capa.jpg"
                  value={form.coverUrl}
                  onChange={e => setForm(prev => ({ ...prev, coverUrl: e.target.value }))}
                />
                <label className="cursor-pointer shrink-0">
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleCoverFileUpload}
                  />
                  <span className="inline-flex items-center justify-center h-9 px-3 rounded-md border border-input bg-background hover:bg-accent hover:text-accent-foreground text-xs gap-1.5">
                    <Upload className="w-3.5 h-3.5" /> Arquivo
                  </span>
                </label>
                {form.coverUrl && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 shrink-0"
                    onClick={() => setForm(prev => ({ ...prev, coverUrl: '' }))}
                    title="Remover imagem"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>
              {form.coverUrl && (
                <div className="mt-2 h-24 w-16 rounded-md overflow-hidden border border-border/60">
                  <MediaCover
                    coverUrl={form.coverUrl}
                    title={form.title || 'Pré-visualização'}
                    category={form.category}
                    className="w-full h-full border-0"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="media-progress-current">{progressLabels.current}</Label>
                <Input
                  id="media-progress-current"
                  type="number"
                  min={0}
                  value={form.progressCurrent}
                  onChange={e => setForm(prev => ({ ...prev, progressCurrent: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="media-progress-total">{progressLabels.total}</Label>
                <Input
                  id="media-progress-total"
                  type="number"
                  min={0}
                  value={form.progressTotal}
                  onChange={e => setForm(prev => ({ ...prev, progressTotal: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Avaliação</Label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map(star => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setForm(prev => ({ ...prev, rating: prev.rating === star ? 0 : star }))}
                    className="p-1 hover:scale-110 transition-transform"
                  >
                    <Star
                      className={cn(
                        'w-5 h-5',
                        star <= form.rating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground/30'
                      )}
                    />
                  </button>
                ))}
                <span className="text-xs text-muted-foreground ml-2">
                  {form.rating > 0 ? `${form.rating} de 5` : 'Sem avaliação'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="media-start-date">Data de Início</Label>
                <Input
                  id="media-start-date"
                  type="date"
                  value={form.startDate}
                  onChange={e => setForm(prev => ({ ...prev, startDate: e.target.value }))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="media-end-date">Data de Conclusão</Label>
                <Input
                  id="media-end-date"
                  type="date"
                  value={form.endDate}
                  onChange={e => setForm(prev => ({ ...prev, endDate: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="media-notes">Resenha / Anotações</Label>
              <Textarea
                id="media-notes"
                rows={3}
                placeholder="Principais aprendizados, citações ou impressões..."
                value={form.notes}
                onChange={e => setForm(prev => ({ ...prev, notes: e.target.value }))}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit">{editingId ? 'Salvar Alterações' : 'Adicionar'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de Detalhes / Resenha */}
      <Dialog open={!!detailItem} onOpenChange={open => !open && setDetailItem(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {detailItem && (() => {
            const catMeta = CATEGORY_META[detailItem.category];
            const statusMeta = STATUS_META[detailItem.status];
            const CatIcon = catMeta.icon;
            const StatusIcon = statusMeta.icon;
            const pct = detailItem.progressTotal > 0
              ? Math.min(100, Math.round((detailItem.progressCurrent / detailItem.progressTotal) * 100))
              : detailItem.status === 'completed'
              ? 100
              : 0;

            return (
              <>
                <DialogHeader>
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    <Badge variant="outline" className="text-[11px] gap-1">
                      <CatIcon className="w-3 h-3" />
                      {catMeta.label}
                    </Badge>
                    <Badge variant="outline" className={cn('text-[11px] gap-1', statusMeta.badgeClass)}>
                      <StatusIcon className="w-3 h-3" />
                      {statusMeta.label}
                    </Badge>
                    {detailItem.subcategory && (
                      <Badge variant="secondary" className="text-[11px]">
                        {detailItem.subcategory}
                      </Badge>
                    )}
                  </div>
                  <DialogTitle className="text-xl">{detailItem.title}</DialogTitle>
                  {(detailItem.creator || detailItem.yearOrSeason) && (
                    <DialogDescription>
                      {[detailItem.creator, detailItem.yearOrSeason].filter(Boolean).join(' • ')}
                    </DialogDescription>
                  )}
                </DialogHeader>

                <div className="space-y-4">
                  {detailItem.coverUrl && (
                    <div className="h-52 w-full rounded-lg overflow-hidden border border-border/60">
                      <MediaCover
                        coverUrl={detailItem.coverUrl}
                        title={detailItem.title}
                        category={detailItem.category}
                        className="w-full h-full border-0"
                      />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">Progresso</span>
                      <span className="font-medium tabular-nums">
                        {detailItem.progressTotal > 0
                          ? `${detailItem.progressCurrent} / ${detailItem.progressTotal} ${catMeta.unit} (${pct}%)`
                          : `${pct}%`}
                      </span>
                    </div>
                    <Progress value={pct} className="h-2" />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map(star => (
                        <Star
                          key={star}
                          className={cn(
                            'w-4 h-4',
                            star <= detailItem.rating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground/30'
                          )}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-3">
                      {detailItem.startDate && <span>Início: {formatShortDate(detailItem.startDate)}</span>}
                      {detailItem.endDate && <span>Conclusão: {formatShortDate(detailItem.endDate)}</span>}
                    </div>
                  </div>

                  {detailItem.notes ? (
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground">Resenha / Anotações</Label>
                      <div className="text-sm whitespace-pre-wrap bg-muted/40 rounded-md p-3 border border-border/50">
                        {detailItem.notes}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">Nenhuma resenha ou anotação registrada.</p>
                  )}
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setDetailItem(null)}>
                    Fechar
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      const target = detailItem;
                      setDetailItem(null);
                      openEditModal(target);
                    }}
                  >
                    <Edit className="w-3.5 h-3.5 mr-1.5" /> Editar
                  </Button>
                </DialogFooter>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
};
