import React, { useMemo, useState } from 'react';
import { useApp, NotionBlock, NotionBlockType, NotionPage } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  FileText,
  Plus,
  Search,
  Star,
  Trash2,
  ChevronRight,
  ChevronDown,
  Heading1,
  Heading2,
  Heading3,
  CheckSquare,
  List,
  Code2,
  Quote,
  AlertCircle,
  Minus,
  Type,
  ArrowUp,
  ArrowDown,
  FolderPlus,
  Sparkles,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const BLOCK_TYPES: {
  type: NotionBlockType;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { type: 'paragraph', label: 'Texto', description: 'Parágrafo simples', icon: Type },
  { type: 'h1', label: 'Título 1', description: 'Seção principal', icon: Heading1 },
  { type: 'h2', label: 'Título 2', description: 'Subtítulo médio', icon: Heading2 },
  { type: 'h3', label: 'Título 3', description: 'Subtítulo pequeno', icon: Heading3 },
  { type: 'todo', label: 'To-do', description: 'Lista com checkbox', icon: CheckSquare },
  { type: 'bullet', label: 'Lista', description: 'Lista com marcadores', icon: List },
  { type: 'code', label: 'Código', description: 'Bloco monospace', icon: Code2 },
  { type: 'quote', label: 'Citação', description: 'Bloco de citação', icon: Quote },
  { type: 'callout', label: 'Callout', description: 'Caixa de destaque', icon: AlertCircle },
  { type: 'divider', label: 'Divisor', description: 'Linha horizontal', icon: Minus },
];

const PAGE_ICONS = ['📄', '📝', '🚀', '💡', '📚', '⚡', '🎯', '🧠', '🛠️', '📌', '🗂️', '✨'];

const COVER_PRESETS = [
  { id: 'none', label: 'Sem capa', className: '' },
  { id: 'slate', label: 'Slate', className: 'bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900' },
  { id: 'indigo', label: 'Índigo', className: 'bg-gradient-to-r from-indigo-950 via-blue-950 to-slate-900' },
  { id: 'emerald', label: 'Esmeralda', className: 'bg-gradient-to-r from-emerald-950 via-teal-950 to-slate-900' },
  { id: 'amber', label: 'Âmbar', className: 'bg-gradient-to-r from-amber-950 via-orange-950 to-slate-900' },
];

const createBlock = (type: NotionBlockType = 'paragraph', content = ''): NotionBlock => ({
  id: `blk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  type,
  content,
  checked: type === 'todo' ? false : undefined,
});

export const NotionWorkspace: React.FC = () => {
  const {
    state: { notionPages = [] },
    currentProject,
    addNotionPage,
    updateNotionPage,
    deleteNotionPage,
  } = useApp();

  const projectPages = useMemo(
    () => (notionPages || []).filter(p => p.projectId === currentProject),
    [notionPages, currentProject]
  );

  const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [slashBlockId, setSlashBlockId] = useState<string | null>(null);
  const [showIconPicker, setShowIconPicker] = useState(false);

  const activePage = useMemo(() => {
    if (selectedPageId) {
      const found = projectPages.find(p => p.id === selectedPageId);
      if (found) return found;
    }
    return projectPages[0] || null;
  }, [projectPages, selectedPageId]);

  const favoritePages = useMemo(
    () => projectPages.filter(p => p.isFavorite),
    [projectPages]
  );

  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return projectPages;
    return projectPages.filter(
      p =>
        p.title.toLowerCase().includes(q) ||
        p.blocks.some(b => b.content.toLowerCase().includes(q))
    );
  }, [projectPages, searchQuery]);

  const handleCreatePage = (parentId?: string) => {
    const created = addNotionPage({
      projectId: currentProject,
      parentId,
      title: 'Sem título',
      icon: '📄',
      coverColor: 'none',
      isFavorite: false,
      blocks: [createBlock('paragraph', '')],
    });
    if (parentId) {
      setExpandedIds(prev => ({ ...prev, [parentId]: true }));
    }
    setSelectedPageId(created.id);
    toast.success(parentId ? 'Subpágina criada!' : 'Nova página criada!');
  };

  const handleDeletePage = (page: NotionPage) => {
    deleteNotionPage(page.id);
    if (activePage?.id === page.id) {
      setSelectedPageId(null);
    }
    toast.success(`"${page.title || 'Sem título'}" removida.`);
  };

  const updateBlocks = (nextBlocks: NotionBlock[]) => {
    if (!activePage) return;
    updateNotionPage(activePage.id, { blocks: nextBlocks });
  };

  const handleBlockChange = (blockId: string, patch: Partial<NotionBlock>) => {
    if (!activePage) return;
    const next = activePage.blocks.map(b => (b.id === blockId ? { ...b, ...patch } : b));
    updateBlocks(next);
  };

  const handleInsertBlockAfter = (afterId: string, type: NotionBlockType = 'paragraph') => {
    if (!activePage) return;
    const idx = activePage.blocks.findIndex(b => b.id === afterId);
    const newBlock = createBlock(type, '');
    const next = [...activePage.blocks];
    next.splice(idx + 1, 0, newBlock);
    updateBlocks(next);
    setSlashBlockId(null);
  };

  const handleRemoveBlock = (blockId: string) => {
    if (!activePage) return;
    if (activePage.blocks.length <= 1) {
      updateBlocks([createBlock('paragraph', '')]);
      return;
    }
    updateBlocks(activePage.blocks.filter(b => b.id !== blockId));
  };

  const handleMoveBlock = (blockId: string, dir: -1 | 1) => {
    if (!activePage) return;
    const idx = activePage.blocks.findIndex(b => b.id === blockId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= activePage.blocks.length) return;
    const next = [...activePage.blocks];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    updateBlocks(next);
  };

  const renderPageTree = (parentId?: string, depth = 0) => {
    const children = (searchQuery.trim() ? filteredPages : projectPages).filter(p =>
      searchQuery.trim() ? true : (p.parentId || undefined) === parentId
    );

    if (searchQuery.trim() && depth > 0) return null;

    return children.map(page => {
      const hasChildren = projectPages.some(p => p.parentId === page.id);
      const isExpanded = !!expandedIds[page.id];
      const isActive = activePage?.id === page.id;

      return (
        <div key={page.id}>
          <div
            className={cn(
              'group flex items-center justify-between gap-1 rounded-md px-2 py-1.5 text-xs cursor-pointer transition-colors',
              isActive ? 'bg-secondary text-foreground font-medium' : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
            )}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            onClick={() => setSelectedPageId(page.id)}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {hasChildren && !searchQuery.trim() ? (
                <button
                  type="button"
                  onClick={e => {
                    e.stopPropagation();
                    setExpandedIds(prev => ({ ...prev, [page.id]: !prev[page.id] }));
                  }}
                  className="p-0.5 hover:bg-muted rounded"
                >
                  {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                </button>
              ) : (
                <span className="w-4 shrink-0" />
              )}
              <span className="shrink-0">{page.icon || '📄'}</span>
              <span className="truncate">{page.title || 'Sem título'}</span>
            </div>

            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  handleCreatePage(page.id);
                }}
                className="p-1 hover:bg-muted rounded"
                title="Adicionar subpágina"
              >
                <Plus className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  handleDeletePage(page);
                }}
                className="p-1 hover:bg-destructive/20 hover:text-destructive rounded"
                title="Excluir página"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>

          {hasChildren && isExpanded && !searchQuery.trim() && renderPageTree(page.id, depth + 1)}
        </div>
      );
    });
  };

  const coverClass = COVER_PRESETS.find(c => c.id === (activePage?.coverColor || 'none'))?.className || '';

  return (
    <div className="flex flex-col lg:flex-row gap-4 min-h-[72vh] animate-in fade-in duration-300">
      {/* Sidebar de Páginas */}
      <aside className="w-full lg:w-64 shrink-0 border border-border/60 rounded-xl bg-card/50 p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold">Notion Workspace</span>
          </div>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleCreatePage()} title="Nova Página">
            <Plus className="w-4 h-4" />
          </Button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Buscar páginas..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>

        {favoritePages.length > 0 && !searchQuery.trim() && (
          <div className="space-y-1">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2">
              Favoritos
            </span>
            {favoritePages.map(fav => (
              <div
                key={`fav_${fav.id}`}
                onClick={() => setSelectedPageId(fav.id)}
                className={cn(
                  'flex items-center gap-2 rounded-md px-2 py-1.5 text-xs cursor-pointer transition-colors',
                  activePage?.id === fav.id
                    ? 'bg-secondary text-foreground font-medium'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                )}
              >
                <span>{fav.icon || '📄'}</span>
                <span className="truncate">{fav.title || 'Sem título'}</span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-1 flex-1 overflow-y-auto">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2">
            Páginas
          </span>
          {projectPages.length === 0 ? (
            <p className="text-xs text-muted-foreground px-2 py-4 text-center">
              Nenhuma página ainda.
            </p>
          ) : (
            renderPageTree(undefined, 0)
          )}
        </div>

        <Button variant="outline" size="sm" className="w-full gap-1.5 text-xs" onClick={() => handleCreatePage()}>
          <Plus className="w-3.5 h-3.5" /> Nova Página
        </Button>
      </aside>

      {/* Editor Principal */}
      <main className="flex-1 border border-border/60 rounded-xl bg-card/40 overflow-hidden flex flex-col">
        {!activePage ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-muted-foreground">
            <FileText className="w-12 h-12 mb-3 opacity-20" />
            <h2 className="text-lg font-semibold text-foreground">Seu Workspace Notion</h2>
            <p className="text-sm max-w-md mt-1 mb-5">
              Crie páginas hierárquicas, organize ideias em blocos de texto, listas de tarefas, código e callouts.
            </p>
            <Button onClick={() => handleCreatePage()} className="gap-2">
              <Plus className="w-4 h-4" /> Criar Primeira Página
            </Button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col">
            {/* Capa opcional */}
            {coverClass && <div className={cn('h-24 w-full border-b border-border/40', coverClass)} />}

            {/* Barra de ações da página */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-3 border-b border-border/40">
              <div className="flex items-center gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowIconPicker(v => !v)}
                    className="text-2xl hover:bg-muted/60 rounded-md p-1 transition-colors"
                    title="Alterar ícone"
                  >
                    {activePage.icon || '📄'}
                  </button>
                  {showIconPicker && (
                    <div className="absolute left-0 top-10 z-20 bg-popover border border-border rounded-lg p-2 shadow-lg grid grid-cols-6 gap-1 w-48">
                      {PAGE_ICONS.map(ic => (
                        <button
                          key={ic}
                          type="button"
                          onClick={() => {
                            updateNotionPage(activePage.id, { icon: ic });
                            setShowIconPicker(false);
                          }}
                          className="p-1.5 hover:bg-muted rounded text-base"
                        >
                          {ic}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  {COVER_PRESETS.map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateNotionPage(activePage.id, { coverColor: preset.id })}
                      className={cn(
                        'w-4 h-4 rounded-full border border-border/60 transition-transform hover:scale-110',
                        preset.id === 'none' ? 'bg-muted/30' : preset.className,
                        activePage.coverColor === preset.id && 'ring-2 ring-primary'
                      )}
                      title={`Capa: ${preset.label}`}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={() => updateNotionPage(activePage.id, { isFavorite: !activePage.isFavorite })}
                >
                  <Star className={cn('w-3.5 h-3.5', activePage.isFavorite && 'text-amber-400 fill-amber-400')} />
                  {activePage.isFavorite ? 'Favorito' : 'Favoritar'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={() => handleCreatePage(activePage.id)}
                >
                  <FolderPlus className="w-3.5 h-3.5" /> Subpágina
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 hover:text-destructive"
                  onClick={() => handleDeletePage(activePage)}
                  title="Excluir página"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>

            {/* Conteúdo da Página */}
            <div className="flex-1 px-6 sm:px-10 py-6 max-w-4xl w-full mx-auto space-y-4">
              <input
                type="text"
                value={activePage.title}
                onChange={e => updateNotionPage(activePage.id, { title: e.target.value })}
                placeholder="Sem título"
                className="w-full bg-transparent text-3xl font-bold tracking-tight outline-none placeholder:text-muted-foreground/40"
              />

              <div className="space-y-1.5 pt-2">
                {activePage.blocks.map((block, index) => (
                  <div key={block.id} className="group relative flex items-start gap-2 rounded-md py-0.5">
                    {/* Controles do bloco */}
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity pt-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setSlashBlockId(slashBlockId === block.id ? null : block.id)}
                        className="p-1 hover:bg-muted rounded text-muted-foreground"
                        title="Alterar tipo / Inserir bloco"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveBlock(block.id, -1)}
                        disabled={index === 0}
                        className="p-1 hover:bg-muted rounded text-muted-foreground disabled:opacity-30"
                        title="Mover para cima"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveBlock(block.id, 1)}
                        disabled={index === activePage.blocks.length - 1}
                        className="p-1 hover:bg-muted rounded text-muted-foreground disabled:opacity-30"
                        title="Mover para baixo"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Renderização do bloco */}
                    <div className="flex-1 min-w-0">
                      {block.type === 'divider' ? (
                        <div className="py-3">
                          <hr className="border-border/60" />
                        </div>
                      ) : block.type === 'todo' ? (
                        <div className="flex items-start gap-2.5 py-1">
                          <Checkbox
                            checked={!!block.checked}
                            onCheckedChange={checked => handleBlockChange(block.id, { checked: !!checked })}
                            className="mt-1"
                          />
                          <input
                            type="text"
                            value={block.content}
                            onChange={e => handleBlockChange(block.id, { content: e.target.value })}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleInsertBlockAfter(block.id, 'todo');
                              } else if (e.key === 'Backspace' && !block.content) {
                                e.preventDefault();
                                handleRemoveBlock(block.id);
                              }
                            }}
                            placeholder="Tarefa..."
                            className={cn(
                              'w-full bg-transparent text-sm outline-none',
                              block.checked && 'line-through text-muted-foreground'
                            )}
                          />
                        </div>
                      ) : block.type === 'bullet' ? (
                        <div className="flex items-start gap-2.5 py-0.5">
                          <span className="text-muted-foreground mt-1 select-none">•</span>
                          <input
                            type="text"
                            value={block.content}
                            onChange={e => handleBlockChange(block.id, { content: e.target.value })}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleInsertBlockAfter(block.id, 'bullet');
                              } else if (e.key === 'Backspace' && !block.content) {
                                e.preventDefault();
                                handleRemoveBlock(block.id);
                              }
                            }}
                            placeholder="Item da lista..."
                            className="w-full bg-transparent text-sm outline-none"
                          />
                        </div>
                      ) : block.type === 'code' ? (
                        <Textarea
                          value={block.content}
                          onChange={e => handleBlockChange(block.id, { content: e.target.value })}
                          placeholder="// Cole ou digite seu código..."
                          rows={3}
                          className="font-mono text-xs bg-muted/40 border-border/60"
                        />
                      ) : block.type === 'quote' ? (
                        <div className="border-l-2 border-primary/60 pl-3 py-1">
                          <input
                            type="text"
                            value={block.content}
                            onChange={e => handleBlockChange(block.id, { content: e.target.value })}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleInsertBlockAfter(block.id, 'paragraph');
                              }
                            }}
                            placeholder="Citação..."
                            className="w-full bg-transparent text-sm italic text-muted-foreground outline-none"
                          />
                        </div>
                      ) : block.type === 'callout' ? (
                        <div className="flex items-start gap-2.5 rounded-lg bg-muted/40 border border-border/60 p-3">
                          <AlertCircle className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                          <input
                            type="text"
                            value={block.content}
                            onChange={e => handleBlockChange(block.id, { content: e.target.value })}
                            onKeyDown={e => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleInsertBlockAfter(block.id, 'paragraph');
                              }
                            }}
                            placeholder="Nota de destaque..."
                            className="w-full bg-transparent text-sm outline-none"
                          />
                        </div>
                      ) : (
                        <input
                          type="text"
                          value={block.content}
                          onChange={e => {
                            const val = e.target.value;
                            handleBlockChange(block.id, { content: val });
                            if (val === '/') {
                              setSlashBlockId(block.id);
                            } else if (slashBlockId === block.id && !val.startsWith('/')) {
                              setSlashBlockId(null);
                            }
                          }}
                          onKeyDown={e => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleInsertBlockAfter(block.id, 'paragraph');
                            } else if (e.key === 'Backspace' && !block.content) {
                              e.preventDefault();
                              handleRemoveBlock(block.id);
                            }
                          }}
                          placeholder={
                            block.type === 'h1'
                              ? 'Título 1'
                              : block.type === 'h2'
                              ? 'Título 2'
                              : block.type === 'h3'
                              ? 'Título 3'
                              : "Digite '/' para comandos ou escreva aqui..."
                          }
                          className={cn(
                            'w-full bg-transparent outline-none py-1',
                            block.type === 'h1' && 'text-2xl font-bold tracking-tight',
                            block.type === 'h2' && 'text-xl font-semibold tracking-tight',
                            block.type === 'h3' && 'text-lg font-medium',
                            block.type === 'paragraph' && 'text-sm'
                          )}
                        />
                      )}

                      {/* Menu Slash / Tipo de Bloco */}
                      {slashBlockId === block.id && (
                        <div className="mt-1 z-20 bg-popover border border-border rounded-lg p-1.5 shadow-lg grid grid-cols-2 sm:grid-cols-5 gap-1">
                          {BLOCK_TYPES.map(bt => {
                            const Icon = bt.icon;
                            return (
                              <button
                                key={bt.type}
                                type="button"
                                onClick={() => {
                                  const cleaned = block.content === '/' ? '' : block.content;
                                  handleBlockChange(block.id, {
                                    type: bt.type,
                                    content: cleaned,
                                    checked: bt.type === 'todo' ? false : undefined,
                                  });
                                  setSlashBlockId(null);
                                }}
                                className="flex items-center gap-1.5 px-2 py-1.5 rounded text-xs hover:bg-muted text-left"
                              >
                                <Icon className="w-3.5 h-3.5 text-primary shrink-0" />
                                <span className="truncate">{bt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRemoveBlock(block.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 hover:text-destructive text-muted-foreground transition-opacity shrink-0"
                      title="Remover bloco"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="pt-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-xs text-muted-foreground gap-1.5"
                  onClick={() => {
                    const last = activePage.blocks[activePage.blocks.length - 1];
                    if (last) {
                      handleInsertBlockAfter(last.id, 'paragraph');
                    } else {
                      updateBlocks([createBlock('paragraph', '')]);
                    }
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> Adicionar bloco
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
