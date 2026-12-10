import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  pdf,
} from '@react-pdf/renderer';
import { useAuth } from '@/contexts/AuthContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

interface InvoiceItem {
  description: string;
  quantity: number;
  unit_price: number;
}

interface Invoice {
  id: string;
  number?: string;
  status: string;
  currency: string;
  client_name: string;
  client_email?: string;
  issue_date?: string;
  due_date?: string;
  notes?: string;
  subtotal: number;
  tax: number;
  total: number;
  items: InvoiceItem[];
  created_at: string;
}

interface BillingConfig {
  company_name?: string;
  company_address?: string;
  company_email?: string;
  company_phone?: string;
  tax_id?: string;
  currency?: string;
  tax_rate?: number;
  payment_terms?: string;
  bank_details?: string;
  logo_url?: string;
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  draft: { label: 'Rascunho', className: 'bg-muted text-muted-foreground' },
  sent: { label: 'Enviada', className: 'bg-blue-500/15 text-blue-600' },
  paid: { label: 'Paga', className: 'bg-green-500/15 text-green-600' },
  overdue: { label: 'Vencida', className: 'bg-destructive/15 text-destructive' },
  void: { label: 'Cancelada', className: 'bg-muted text-muted-foreground' },
};

const formatMoney = (value: number, currency = 'USD') => {
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
    }).format(value || 0);
  } catch {
    return `${currency} ${(value || 0).toFixed(2)}`;
  }
};

const formatDate = (value?: string) => {
  if (!value) return '—';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('pt-BR');
};

const calcTotals = (items: InvoiceItem[], taxRate: number) => {
  const subtotal = items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0),
    0
  );
  const tax = (subtotal * (Number(taxRate) || 0)) / 100;
  return {
    subtotal: Math.round(subtotal * 100) / 100,
    tax: Math.round(tax * 100) / 100,
    total: Math.round((subtotal + tax) * 100) / 100,
  };
};

const pdfStyles = StyleSheet.create({
  page: {
    padding: 40,
    fontSize: 10,
    fontFamily: 'Helvetica',
    color: '#111827',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 28,
    paddingBottom: 16,
    borderBottomWidth: 2,
    borderBottomColor: '#111827',
  },
  brand: { maxWidth: '60%' },
  brandName: { fontSize: 18, fontWeight: 'bold', marginBottom: 4 },
  muted: { color: '#6b7280', marginBottom: 2 },
  titleBlock: { alignItems: 'flex-end' },
  title: { fontSize: 24, fontWeight: 'bold', letterSpacing: 1 },
  section: { marginBottom: 20 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 'bold',
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: '#6b7280',
    marginBottom: 8,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  label: { color: '#6b7280' },
  tableHeader: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#111827',
    paddingBottom: 6,
    marginBottom: 4,
    fontWeight: 'bold',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    paddingVertical: 6,
  },
  colDesc: { width: '50%' },
  colQty: { width: '15%', textAlign: 'right' },
  colPrice: { width: '17%', textAlign: 'right' },
  colTotal: { width: '18%', textAlign: 'right' },
  totals: { marginTop: 12, alignItems: 'flex-end' },
  totalRow: { flexDirection: 'row', marginBottom: 4 },
  totalLabel: { width: 120, textAlign: 'right', marginRight: 8 },
  totalValue: { width: 90, textAlign: 'right' },
  grandRow: {
    flexDirection: 'row',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#111827',
    fontWeight: 'bold',
    fontSize: 12,
  },
  footer: { marginTop: 32, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#e5e7eb' },
});

const InvoicePDF = ({
  invoice,
  config,
}: {
  invoice: Invoice;
  config: BillingConfig | null;
}) => (
  <Document>
    <Page size="A4" style={pdfStyles.page}>
      <View style={pdfStyles.header}>
        <View style={pdfStyles.brand}>
          <Text style={pdfStyles.brandName}>
            {config?.company_name || 'Minha Empresa'}
          </Text>
          {config?.company_address ? (
            <Text style={pdfStyles.muted}>{config.company_address}</Text>
          ) : null}
          {config?.company_email ? (
            <Text style={pdfStyles.muted}>{config.company_email}</Text>
          ) : null}
          {config?.company_phone ? (
            <Text style={pdfStyles.muted}>{config.company_phone}</Text>
          ) : null}
          {config?.tax_id ? (
            <Text style={pdfStyles.muted}>CNPJ/CPF: {config.tax_id}</Text>
          ) : null}
        </View>
        <View style={pdfStyles.titleBlock}>
          <Text style={pdfStyles.title}>FATURA</Text>
          <Text style={pdfStyles.muted}>Nº {invoice.number || '—'}</Text>
          <Text style={pdfStyles.muted}>
            Emissão: {formatDate(invoice.issue_date)}
          </Text>
          {invoice.due_date ? (
            <Text style={pdfStyles.muted}>Vencimento: {formatDate(invoice.due_date)}</Text>
          ) : null}
        </View>
      </View>

      <View style={pdfStyles.section}>
        <Text style={pdfStyles.sectionTitle}>Cliente</Text>
        <Text style={{ fontWeight: 'bold', marginBottom: 2 }}>
          {invoice.client_name}
        </Text>
        {invoice.client_email ? (
          <Text style={pdfStyles.muted}>{invoice.client_email}</Text>
        ) : null}
      </View>

      <View style={pdfStyles.section}>
        <Text style={pdfStyles.sectionTitle}>Itens</Text>
        <View style={pdfStyles.tableHeader}>
          <Text style={pdfStyles.colDesc}>Descrição</Text>
          <Text style={pdfStyles.colQty}>Qtd</Text>
          <Text style={pdfStyles.colPrice}>Unitário</Text>
          <Text style={pdfStyles.colTotal}>Total</Text>
        </View>
        {(invoice.items || []).map((item, index) => (
          <View key={index} style={pdfStyles.tableRow}>
            <Text style={pdfStyles.colDesc}>{item.description}</Text>
            <Text style={pdfStyles.colQty}>{item.quantity}</Text>
            <Text style={pdfStyles.colPrice}>
              {formatMoney(item.unit_price, invoice.currency)}
            </Text>
            <Text style={pdfStyles.colTotal}>
              {formatMoney(item.quantity * item.unit_price, invoice.currency)}
            </Text>
          </View>
        ))}
      </View>

      <View style={pdfStyles.totals}>
        <View style={pdfStyles.totalRow}>
          <Text style={pdfStyles.totalLabel}>Subtotal</Text>
          <Text style={pdfStyles.totalValue}>
            {formatMoney(invoice.subtotal, invoice.currency)}
          </Text>
        </View>
        <View style={pdfStyles.totalRow}>
          <Text style={pdfStyles.totalLabel}>Impostos</Text>
          <Text style={pdfStyles.totalValue}>
            {formatMoney(invoice.tax, invoice.currency)}
          </Text>
        </View>
        <View style={pdfStyles.grandRow}>
          <Text style={pdfStyles.totalLabel}>Total</Text>
          <Text style={pdfStyles.totalValue}>
            {formatMoney(invoice.total, invoice.currency)}
          </Text>
        </View>
      </View>

      {invoice.notes ? (
        <View style={pdfStyles.footer}>
          <Text style={pdfStyles.sectionTitle}>Observações</Text>
          <Text>{invoice.notes}</Text>
        </View>
      ) : null}

      {config?.payment_terms ? (
        <View style={pdfStyles.footer}>
          <Text style={pdfStyles.sectionTitle}>Condições de pagamento</Text>
          <Text>{config.payment_terms}</Text>
          {config.bank_details ? <Text>{config.bank_details}</Text> : null}
        </View>
      ) : null}
    </Page>
  </Document>
);

const emptyItem = (): InvoiceItem => ({
  description: '',
  quantity: 1,
  unit_price: 0,
});

const todayISO = () => new Date().toISOString().slice(0, 10);

const Billing = () => {
  const { user, token } = useAuth();
  const navigate = useNavigate();

  const [isLoading, setIsLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [config, setConfig] = useState<BillingConfig | null>(null);

  const [form, setForm] = useState({
    client_name: '',
    client_email: '',
    issue_date: todayISO(),
    due_date: '',
    tax_rate: 0,
    notes: '',
  });
  const [items, setItems] = useState<InvoiceItem[]>([emptyItem()]);

  const [configForm, setConfigForm] = useState<BillingConfig>({
    company_name: '',
    company_address: '',
    company_email: '',
    company_phone: '',
    tax_id: '',
    currency: 'USD',
    tax_rate: 0,
    payment_terms: '',
    bank_details: '',
    logo_url: '',
  });

  useEffect(() => {
    if (!user) {
      navigate('/auth');
    }
  }, [user, navigate]);

  useEffect(() => {
    if (user) fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const headers = { Authorization: `Bearer ${token}` };
      const [invRes, cfgRes] = await Promise.all([
        fetch('/api/invoices', { headers }),
        fetch('/api/invoices/config', { headers }),
      ]);

      if (invRes.status === 401) {
        navigate('/auth');
        return;
      }

      if (invRes.ok) {
        const data = await invRes.json();
        setInvoices(data.invoices || []);
      }

      if (cfgRes.ok) {
        const data = await cfgRes.json();
        if (data.config) {
          setConfig(data.config);
          setConfigForm((prev) => ({ ...prev, ...data.config }));
        }
      }
    } catch {
      toast.error('Erro ao carregar dados de faturamento');
    } finally {
      setIsLoading(false);
    }
  };

  const previewTotals = useMemo(
    () => calcTotals(items, Number(form.tax_rate) || 0),
    [items, form.tax_rate]
  );

  const stats = useMemo(() => {
    const paid = invoices.filter((inv) => inv.status === 'paid');
    const pending = invoices.filter(
      (inv) => inv.status === 'draft' || inv.status === 'sent' || inv.status === 'overdue'
    );
    return {
      count: invoices.length,
      paidTotal: paid.reduce((sum, inv) => sum + inv.total, 0),
      pendingTotal: pending.reduce((sum, inv) => sum + inv.total, 0),
      currency: invoices[0]?.currency || configForm.currency || 'USD',
    };
  }, [invoices, configForm.currency]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.client_name.trim()) {
      toast.error('Informe o nome do cliente');
      return;
    }

    const validItems = items.filter(
      (item) => item.description.trim() && Number(item.quantity) > 0
    );
    if (validItems.length === 0) {
      toast.error('Adicione ao menos um item');
      return;
    }

    const toastId = toast.loading('Salvando fatura...');
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          client_name: form.client_name.trim(),
          client_email: form.client_email.trim() || undefined,
          issue_date: form.issue_date || undefined,
          due_date: form.due_date || undefined,
          tax_rate: Number(form.tax_rate) || 0,
          notes: form.notes.trim() || undefined,
          items: validItems.map((item) => ({
            description: item.description.trim(),
            quantity: Number(item.quantity),
            unit_price: Number(item.unit_price) || 0,
          })),
        }),
      });

      const data = await res.json().catch(() => null);

      if (res.ok) {
        toast.success('Fatura criada com sucesso', { id: toastId });
        setForm({
          client_name: '',
          client_email: '',
          issue_date: todayISO(),
          due_date: '',
          tax_rate: 0,
          notes: '',
        });
        setItems([emptyItem()]);
        await fetchData();
      } else {
        toast.error(data?.error || 'Erro ao criar fatura', { id: toastId });
      }
    } catch {
      toast.error('Erro na conexão', { id: toastId });
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!configForm.company_name?.trim()) {
      toast.error('Informe o nome da empresa');
      return;
    }

    const toastId = toast.loading('Salvando configurações...');
    try {
      const res = await fetch('/api/invoices/config', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          company_name: configForm.company_name.trim(),
          company_address: configForm.company_address || undefined,
          company_email: configForm.company_email || undefined,
          company_phone: configForm.company_phone || undefined,
          tax_id: configForm.tax_id || undefined,
          currency: configForm.currency || 'USD',
          tax_rate: Number(configForm.tax_rate) || 0,
          payment_terms: configForm.payment_terms || undefined,
          bank_details: configForm.bank_details || undefined,
          logo_url: configForm.logo_url || undefined,
        }),
      });

      const data = await res.json().catch(() => null);

      if (res.ok) {
        toast.success('Configurações salvas com sucesso', { id: toastId });
        setConfig(data.config);
      } else {
        toast.error(data?.error || 'Erro ao salvar configurações', { id: toastId });
      }
    } catch {
      toast.error('Erro na conexão', { id: toastId });
    }
  };

  const updateStatus = async (invoice: Invoice, status: string) => {
    const toastId = toast.loading('Atualizando status...');
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });

      if (res.ok) {
        toast.success('Status atualizado', { id: toastId });
        await fetchData();
      } else {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || 'Erro ao atualizar status', { id: toastId });
      }
    } catch {
      toast.error('Erro na conexão', { id: toastId });
    }
  };

  const handleDelete = async (invoice: Invoice) => {
    if (!window.confirm(`Excluir a fatura ${invoice.number || ''}?`)) return;

    const toastId = toast.loading('Excluindo fatura...');
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        toast.success('Fatura excluída', { id: toastId });
        await fetchData();
      } else {
        const data = await res.json().catch(() => null);
        toast.error(data?.error || 'Erro ao excluir fatura', { id: toastId });
      }
    } catch {
      toast.error('Erro na conexão', { id: toastId });
    }
  };

  const handlePdf = async (invoice: Invoice, mode: 'view' | 'download') => {
    try {
      const blob = await pdf(<InvoicePDF invoice={invoice} config={config} />).toBlob();
      const url = URL.createObjectURL(blob);

      if (mode === 'view') {
        window.open(url, '_blank');
      } else {
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${invoice.number || 'fatura'}.pdf`;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch {
      toast.error('Erro ao gerar PDF');
    }
  };

  const setItem = (index: number, patch: Partial<InvoiceItem>) => {
    setItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background text-foreground p-4 md:p-10">
      <div className="max-w-7xl mx-auto space-y-8 pb-20">
        <div className="space-y-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/')}
            className="px-0 hover:bg-transparent text-muted-foreground mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Voltar ao App
          </Button>
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-black tracking-tight">Faturamento</h1>
              <p className="text-sm text-muted-foreground font-medium">
                Crie, gerencie e exporte faturas em PDF
              </p>
            </div>
            <Button
              variant="outline"
              className="w-fit font-bold"
              onClick={() => fetchData()}
            >
              <FileText className="w-4 h-4 mr-2" />
              Atualizar
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="bg-card/50 backdrop-blur-sm border-primary/20">
            <CardHeader className="pb-2">
              <CardDescription>Total de faturas</CardDescription>
              <CardTitle className="text-2xl font-black">{stats.count}</CardTitle>
            </CardHeader>
          </Card>
          <Card className="bg-card/50 backdrop-blur-sm border-primary/20">
            <CardHeader className="pb-2">
              <CardDescription>Total recebido</CardDescription>
              <CardTitle className="text-2xl font-black text-green-600">
                {formatMoney(stats.paidTotal, stats.currency)}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card className="bg-card/50 backdrop-blur-sm border-primary/20">
            <CardHeader className="pb-2">
              <CardDescription>Pendente</CardDescription>
              <CardTitle className="text-2xl font-black text-amber-600">
                {formatMoney(stats.pendingTotal, stats.currency)}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Tabs defaultValue="invoices" className="space-y-6">
          <TabsList className="bg-muted/50 p-1 border h-10">
            <TabsTrigger value="invoices" className="gap-2 text-xs md:text-sm">
              <FileText className="w-4 h-4" />
              Faturas
            </TabsTrigger>
            <TabsTrigger value="create" className="gap-2 text-xs md:text-sm">
              <Plus className="w-4 h-4" />
              Nova Fatura
            </TabsTrigger>
            <TabsTrigger value="config" className="gap-2 text-xs md:text-sm">
              <CheckCircle2 className="w-4 h-4" />
              Configurações
            </TabsTrigger>
          </TabsList>

          <TabsContent value="invoices">
            {isLoading ? (
              <div className="flex items-center justify-center py-20 text-muted-foreground">
                Carregando faturas...
              </div>
            ) : invoices.length === 0 ? (
              <Card className="bg-card/50 backdrop-blur-sm border-primary/20">
                <CardContent className="py-16 text-center space-y-3">
                  <FileText className="w-10 h-10 mx-auto text-muted-foreground" />
                  <p className="font-medium">Nenhuma fatura encontrada</p>
                  <p className="text-sm text-muted-foreground">
                    Crie sua primeira fatura na aba "Nova Fatura".
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {invoices.map((invoice) => {
                  const meta =
                    STATUS_META[invoice.status] || STATUS_META.draft;
                  return (
                    <Card
                      key={invoice.id}
                      className="bg-card/50 backdrop-blur-sm border-primary/20 shadow-xl overflow-hidden group"
                    >
                      <div className="h-1 w-full bg-primary/20" />
                      <CardHeader className="flex flex-row items-center justify-between pb-2">
                        <div>
                          <CardTitle className="text-base font-bold">
                            {invoice.number || 'Sem número'}
                          </CardTitle>
                          <CardDescription className="mt-1">
                            {invoice.client_name}
                          </CardDescription>
                        </div>
                        <Badge className={meta.className}>{meta.label}</Badge>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Emissão</span>
                          <span className="font-medium">
                            {formatDate(invoice.issue_date)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-muted-foreground">Vencimento</span>
                          <span className="font-medium">
                            {formatDate(invoice.due_date)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm pt-2 border-t">
                          <span className="text-muted-foreground">Total</span>
                          <span className="font-black text-base">
                            {formatMoney(invoice.total, invoice.currency)}
                          </span>
                        </div>
                      </CardContent>
                      <CardFooter className="flex flex-wrap gap-2 pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs"
                          onClick={() => handlePdf(invoice, 'view')}
                        >
                          <Eye className="w-3.5 h-3.5 mr-1.5" />
                          Visualizar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs"
                          onClick={() => handlePdf(invoice, 'download')}
                        >
                          <Download className="w-3.5 h-3.5 mr-1.5" />
                          Baixar PDF
                        </Button>
                        {invoice.status === 'draft' && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            onClick={() => updateStatus(invoice, 'sent')}
                          >
                            <Send className="w-3.5 h-3.5 mr-1.5" />
                            Enviar
                          </Button>
                        )}
                        {(invoice.status === 'draft' ||
                          invoice.status === 'sent' ||
                          invoice.status === 'overdue') && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="text-xs"
                            onClick={() => updateStatus(invoice, 'paid')}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                            Marcar paga
                          </Button>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs text-destructive hover:text-destructive ml-auto"
                          onClick={() => handleDelete(invoice)}
                        >
                          <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                          Excluir
                        </Button>
                      </CardFooter>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="create">
            <form onSubmit={handleCreate} className="space-y-6">
              <Card className="bg-card/50 backdrop-blur-sm border-primary/20 shadow-xl overflow-hidden">
                <div className="h-1 w-full bg-primary/20" />
                <CardHeader>
                  <CardTitle className="text-lg font-bold">Dados da fatura</CardTitle>
                  <CardDescription>
                    Preencha o cliente, os itens e as condições
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="client_name">Nome do cliente *</Label>
                      <Input
                        id="client_name"
                        value={form.client_name}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, client_name: e.target.value }))
                        }
                        placeholder="Empresa ou pessoa"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="client_email">E-mail do cliente</Label>
                      <Input
                        id="client_email"
                        type="email"
                        value={form.client_email}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, client_email: e.target.value }))
                        }
                        placeholder="cliente@exemplo.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="issue_date">Data de emissão</Label>
                      <Input
                        id="issue_date"
                        type="date"
                        value={form.issue_date}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, issue_date: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="due_date">Vencimento</Label>
                      <Input
                        id="due_date"
                        type="date"
                        value={form.due_date}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, due_date: e.target.value }))
                        }
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="tax_rate">Imposto (%)</Label>
                      <Input
                        id="tax_rate"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={form.tax_rate}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, tax_rate: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card/50 backdrop-blur-sm border-primary/20 shadow-xl overflow-hidden">
                <div className="h-1 w-full bg-primary/20" />
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="text-lg font-bold">Itens</CardTitle>
                    <CardDescription>
                      Descrição, quantidade e preço unitário
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setItems((prev) => [...prev, emptyItem()])}
                  >
                    <Plus className="w-4 h-4 mr-1.5" />
                    Adicionar item
                  </Button>
                </CardHeader>
                <CardContent className="space-y-4">
                  {items.map((item, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-1 md:grid-cols-[1fr_100px_140px_100px_40px] gap-3 items-end p-3 rounded-md border bg-muted/20"
                    >
                      <div className="space-y-1">
                        <Label className="text-xs">Descrição</Label>
                        <Input
                          value={item.description}
                          onChange={(e) => setItem(index, { description: e.target.value })}
                          placeholder="Serviço ou produto"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Qtd</Label>
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={item.quantity}
                          onChange={(e) =>
                            setItem(index, { quantity: Number(e.target.value) })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Unitário</Label>
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) =>
                            setItem(index, { unit_price: Number(e.target.value) })
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Total</Label>
                        <div className="h-9 flex items-center text-sm font-bold">
                          {formatMoney(
                            (Number(item.quantity) || 0) * (Number(item.unit_price) || 0),
                            configForm.currency
                          )}
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-destructive"
                        disabled={items.length === 1}
                        onClick={() =>
                          setItems((prev) => prev.filter((_, i) => i !== index))
                        }
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}

                  <div className="flex flex-col items-end gap-1 pt-4 border-t text-sm">
                    <div className="flex gap-6">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="font-medium w-32 text-right">
                        {formatMoney(previewTotals.subtotal, configForm.currency)}
                      </span>
                    </div>
                    <div className="flex gap-6">
                      <span className="text-muted-foreground">Impostos</span>
                      <span className="font-medium w-32 text-right">
                        {formatMoney(previewTotals.tax, configForm.currency)}
                      </span>
                    </div>
                    <div className="flex gap-6">
                      <span className="font-bold">Total</span>
                      <span className="font-black w-32 text-right">
                        {formatMoney(previewTotals.total, configForm.currency)}
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card/50 backdrop-blur-sm border-primary/20 shadow-xl overflow-hidden">
                <div className="h-1 w-full bg-primary/20" />
                <CardHeader>
                  <CardTitle className="text-lg font-bold">Observações</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Label htmlFor="notes">Observações da fatura</Label>
                  <textarea
                    id="notes"
                    value={form.notes}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, notes: e.target.value }))
                    }
                    placeholder="Informações adicionais exibidas no PDF"
                    className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  />
                </CardContent>
                <CardFooter className="justify-end">
                  <Button type="submit" className="font-bold">
                    <Plus className="w-4 h-4 mr-2" />
                    Criar fatura
                  </Button>
                </CardFooter>
              </Card>
            </form>
          </TabsContent>

          <TabsContent value="config">
            <form onSubmit={handleSaveConfig} className="space-y-6">
              <Card className="bg-card/50 backdrop-blur-sm border-primary/20 shadow-xl overflow-hidden">
                <div className="h-1 w-full bg-primary/20" />
                <CardHeader>
                  <CardTitle className="text-lg font-bold">
                    Dados da empresa
                  </CardTitle>
                  <CardDescription>
                    Exibidos no cabeçalho de todas as faturas em PDF
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="company_name">Nome da empresa *</Label>
                      <Input
                        id="company_name"
                        value={configForm.company_name || ''}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            company_name: e.target.value,
                          }))
                        }
                        placeholder="Sua Empresa Ltda"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="tax_id">CNPJ / CPF</Label>
                      <Input
                        id="tax_id"
                        value={configForm.tax_id || ''}
                        onChange={(e) =>
                          setConfigForm((prev) => ({ ...prev, tax_id: e.target.value }))
                        }
                        placeholder="00.000.000/0000-00"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="company_email">E-mail</Label>
                      <Input
                        id="company_email"
                        type="email"
                        value={configForm.company_email || ''}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            company_email: e.target.value,
                          }))
                        }
                        placeholder="contato@empresa.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="company_phone">Telefone</Label>
                      <Input
                        id="company_phone"
                        value={configForm.company_phone || ''}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            company_phone: e.target.value,
                          }))
                        }
                        placeholder="(11) 99999-9999"
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="company_address">Endereço</Label>
                      <Input
                        id="company_address"
                        value={configForm.company_address || ''}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            company_address: e.target.value,
                          }))
                        }
                        placeholder="Rua, número, cidade, estado"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card/50 backdrop-blur-sm border-primary/20 shadow-xl overflow-hidden">
                <div className="h-1 w-full bg-primary/20" />
                <CardHeader>
                  <CardTitle className="text-lg font-bold">
                    Faturamento padrão
                  </CardTitle>
                  <CardDescription>
                    Valores usados como base nas novas faturas
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="currency">Moeda</Label>
                      <Input
                        id="currency"
                        value={configForm.currency || 'USD'}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            currency: e.target.value.toUpperCase().slice(0, 3),
                          }))
                        }
                        placeholder="USD"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="config_tax_rate">Imposto padrão (%)</Label>
                      <Input
                        id="config_tax_rate"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        value={configForm.tax_rate ?? 0}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            tax_rate: Number(e.target.value),
                          }))
                        }
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="payment_terms">Condições de pagamento</Label>
                      <Input
                        id="payment_terms"
                        value={configForm.payment_terms || ''}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            payment_terms: e.target.value,
                          }))
                        }
                        placeholder="Ex.: Pagamento em até 15 dias"
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="bank_details">Dados bancários</Label>
                      <Input
                        id="bank_details"
                        value={configForm.bank_details || ''}
                        onChange={(e) =>
                          setConfigForm((prev) => ({
                            ...prev,
                            bank_details: e.target.value,
                          }))
                        }
                        placeholder="Banco, agência e conta"
                      />
                    </div>
                  </div>
                </CardContent>
                <CardFooter className="justify-end">
                  <Button type="submit" className="font-bold">
                    Salvar configurações
                  </Button>
                </CardFooter>
              </Card>
            </form>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Billing;
