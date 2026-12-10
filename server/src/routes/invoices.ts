import { Router, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import db from '../db';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';

const router = Router();

const itemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().positive(),
  unit_price: z.number().nonnegative(),
});

const invoiceStatusEnum = z.enum(['draft', 'sent', 'paid', 'overdue', 'void']);

const createInvoiceSchema = z.object({
  client_name: z.string().min(1),
  client_email: z.string().email().optional(),
  currency: z.string().length(3).optional(),
  issue_date: z.string().optional(),
  due_date: z.string().optional(),
  notes: z.string().optional(),
  tax_rate: z.number().min(0).max(100).optional(),
  items: z.array(itemSchema).min(1),
  number: z.string().optional(),
  status: invoiceStatusEnum.optional(),
});

const updateInvoiceSchema = z.object({
  client_name: z.string().min(1).optional(),
  client_email: z.string().email().optional(),
  currency: z.string().length(3).optional(),
  issue_date: z.string().optional(),
  due_date: z.string().optional(),
  notes: z.string().optional(),
  tax_rate: z.number().min(0).max(100).optional(),
  items: z.array(itemSchema).min(1).optional(),
  number: z.string().optional(),
  status: invoiceStatusEnum.optional(),
});

const billingConfigSchema = z.object({
  company_name: z.string().min(1).optional(),
  company_address: z.string().optional(),
  company_email: z.string().email().optional(),
  company_phone: z.string().optional(),
  tax_id: z.string().optional(),
  currency: z.string().length(3).optional(),
  tax_rate: z.number().min(0).max(100).optional(),
  payment_terms: z.string().optional(),
  bank_details: z.string().optional(),
  logo_url: z.string().optional(),
});

function calcTotals(items: z.infer<typeof itemSchema>[], taxRate: number) {
  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
  const tax = subtotal * (taxRate / 100);
  const round = (n: number) => Math.round(n * 100) / 100;
  return { subtotal: round(subtotal), tax: round(tax), total: round(subtotal + tax) };
}

function formatInvoiceNumber(userId: string): string {
  const count = db
    .prepare('SELECT COUNT(*) as count FROM invoices WHERE user_id = ?')
    .get(userId) as { count: number };
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  return `INV-${ym}-${String(count.count + 1).padStart(4, '0')}`;
}

function mapInvoice(row: any) {
  let items: any[] = [];
  try {
    items = typeof row.items === 'string' ? JSON.parse(row.items) : row.items || [];
  } catch {
    items = [];
  }
  return { ...row, items };
}

router.get('/', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const orgId = req.organizationId;

    const rows = orgId
      ? (db
          .prepare(
            'SELECT * FROM invoices WHERE user_id = ? OR organization_id = ? ORDER BY created_at DESC'
          )
          .all(userId, orgId) as any[])
      : (db
          .prepare('SELECT * FROM invoices WHERE user_id = ? ORDER BY created_at DESC')
          .all(userId) as any[]);

    res.json({ invoices: rows.map(mapInvoice) });
  } catch (error) {
    console.error('[GET /invoices] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const orgId = req.organizationId;
    const parsed = createInvoiceSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input', issues: parsed.error.issues });
    }

    const data = parsed.data;
    const config = db
      .prepare('SELECT currency, tax_rate FROM billing_configs WHERE user_id = ?')
      .get(userId) as any;

    const currency = data.currency || config?.currency || 'USD';
    const taxRate = data.tax_rate ?? config?.tax_rate ?? 0;
    const { subtotal, tax, total } = calcTotals(data.items, taxRate);
    const number = data.number || formatInvoiceNumber(userId);
    const id = uuidv4();
    const status = data.status || 'draft';

    db.prepare(
      `INSERT INTO invoices (id, organization_id, user_id, client_name, client_email, number, status, currency, subtotal, tax, total, issue_date, due_date, notes, items)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      orgId || null,
      userId,
      data.client_name,
      data.client_email || null,
      number,
      status,
      currency,
      subtotal,
      tax,
      total,
      data.issue_date || new Date().toISOString().slice(0, 10),
      data.due_date || null,
      data.notes || null,
      JSON.stringify(data.items)
    );

    const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as any;
    res.status(201).json({ invoice: mapInvoice(row) });
  } catch (error) {
    console.error('[POST /invoices] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/config', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const row = db.prepare('SELECT * FROM billing_configs WHERE user_id = ?').get(userId) as any;
    res.json({ config: row || null });
  } catch (error) {
    console.error('[GET /invoices/config] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/config', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const orgId = req.organizationId;
    const parsed = billingConfigSchema.safeParse(req.body);

    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input', issues: parsed.error.issues });
    }

    const data = parsed.data;
    const existing = db
      .prepare('SELECT id FROM billing_configs WHERE user_id = ?')
      .get(userId) as any;

    if (existing) {
      db.prepare(
        `UPDATE billing_configs SET
          company_name = COALESCE(?, company_name),
          company_address = COALESCE(?, company_address),
          company_email = COALESCE(?, company_email),
          company_phone = COALESCE(?, company_phone),
          tax_id = COALESCE(?, tax_id),
          currency = COALESCE(?, currency),
          tax_rate = COALESCE(?, tax_rate),
          payment_terms = COALESCE(?, payment_terms),
          bank_details = COALESCE(?, bank_details),
          logo_url = COALESCE(?, logo_url),
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?`
      ).run(
        data.company_name ?? null,
        data.company_address ?? null,
        data.company_email ?? null,
        data.company_phone ?? null,
        data.tax_id ?? null,
        data.currency ?? null,
        data.tax_rate ?? null,
        data.payment_terms ?? null,
        data.bank_details ?? null,
        data.logo_url ?? null,
        existing.id
      );
    } else {
      db.prepare(
        `INSERT INTO billing_configs (id, organization_id, user_id, company_name, company_address, company_email, company_phone, tax_id, currency, tax_rate, payment_terms, bank_details, logo_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        uuidv4(),
        orgId || null,
        userId,
        data.company_name || null,
        data.company_address || null,
        data.company_email || null,
        data.company_phone || null,
        data.tax_id || null,
        data.currency || 'USD',
        data.tax_rate ?? 0,
        data.payment_terms || null,
        data.bank_details || null,
        data.logo_url || null
      );
    }

    const row = db.prepare('SELECT * FROM billing_configs WHERE user_id = ?').get(userId) as any;
    res.json({ config: row });
  } catch (error) {
    console.error('[PUT /invoices/config] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const orgId = req.organizationId;
    const { id } = req.params;

    const row = db
      .prepare('SELECT * FROM invoices WHERE id = ? AND (user_id = ? OR organization_id = ?)')
      .get(id, userId, orgId || null) as any;

    if (!row) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    res.json({ invoice: mapInvoice(row) });
  } catch (error) {
    console.error('[GET /invoices/:id] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.patch('/:id', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const orgId = req.organizationId;
    const { id } = req.params;

    const existing = db
      .prepare('SELECT * FROM invoices WHERE id = ? AND (user_id = ? OR organization_id = ?)')
      .get(id, userId, orgId || null) as any;

    if (!existing) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    const parsed = updateInvoiceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid input', issues: parsed.error.issues });
    }

    const data = parsed.data;
    const prevItems = typeof existing.items === 'string' ? JSON.parse(existing.items) : existing.items;
    const items = data.items || prevItems;
    const prevTaxRate = existing.subtotal > 0 ? (existing.tax / existing.subtotal) * 100 : 0;
    const taxRate = data.tax_rate ?? prevTaxRate;
    const { subtotal, tax, total } = calcTotals(items, taxRate);

    db.prepare(
      `UPDATE invoices SET
        client_name = COALESCE(?, client_name),
        client_email = COALESCE(?, client_email),
        number = COALESCE(?, number),
        status = COALESCE(?, status),
        currency = COALESCE(?, currency),
        subtotal = ?,
        tax = ?,
        total = ?,
        issue_date = COALESCE(?, issue_date),
        due_date = COALESCE(?, due_date),
        notes = COALESCE(?, notes),
        items = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`
    ).run(
      data.client_name ?? null,
      data.client_email ?? null,
      data.number ?? null,
      data.status ?? null,
      data.currency ?? null,
      subtotal,
      tax,
      total,
      data.issue_date ?? null,
      data.due_date ?? null,
      data.notes ?? null,
      JSON.stringify(items),
      id
    );

    const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id) as any;
    res.json({ invoice: mapInvoice(row) });
  } catch (error) {
    console.error('[PATCH /invoices/:id] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/:id', (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    const orgId = req.organizationId;
    const { id } = req.params;

    const existing = db
      .prepare('SELECT id FROM invoices WHERE id = ? AND (user_id = ? OR organization_id = ?)')
      .get(id, userId, orgId || null) as any;

    if (!existing) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
    res.json({ success: true });
  } catch (error) {
    console.error('[DELETE /invoices/:id] Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
