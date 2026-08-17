import { useCallback, useEffect, useMemo, useState } from 'react';
import { createAccount, createTransaction, enableCurrency, getAccounts, getBackendName, getCurrencies, getTransactions, type Account, type Transaction } from './firefly';

const navigation = [
  ['Daily', ['Overview', 'Transactions', 'Accounts']],
  ['Plan', ['Budgets', 'Bills & subscriptions', 'Piggy banks']],
  ['Organise', ['Categories & tags', 'Rules']],
  ['Understand', ['Reports', 'Import & export', 'API & settings']]
] as const;

function formatMoney(transaction: Transaction) {
  const amount = Number(transaction.attributes.amount);
  const prefix = transaction.attributes.type === 'deposit' ? '+' : transaction.attributes.type === 'transfer' ? '↔' : '−';
  return `${prefix} ${transaction.attributes.currency_symbol}${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value));
}

function localDate() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

type TransactionType = 'withdrawal' | 'deposit' | 'transfer';

const initialTransactionForm = {
  type: 'withdrawal' as TransactionType,
  date: localDate(),
  amount: '',
  description: '',
  sourceId: '',
  destinationId: ''
};

const initialAccountForm = {
  name: '',
  type: 'asset' as 'asset' | 'expense' | 'revenue' | 'liability',
  accountRole: 'defaultAsset' as 'defaultAsset' | 'sharedAsset' | 'savingAsset' | 'cashWalletAsset',
  currencyCode: '',
  openingBalance: '',
  openingBalanceDate: localDate()
};

function accountLabel(account: Account) {
  return `${account.attributes.name} · ${account.attributes.type}`;
}

function transactionTypeLabel(type: Transaction['attributes']['type']) {
  return type === 'withdrawal' ? 'Withdrawal' : type === 'deposit' ? 'Deposit' : 'Transfer';
}

function TransactionsWorkspace({ transactions, status }: { transactions: Transaction[]; status: 'loading' | 'ready' | 'error' }) {
  const [filter, setFilter] = useState<'all' | Transaction['attributes']['type']>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Transaction | null>(null);
  const query = search.trim().toLowerCase();
  const visible = useMemo(() => transactions.filter((transaction) => {
    const matchesType = filter === 'all' || transaction.attributes.type === filter;
    const matchesSearch = !query || [transaction.attributes.description, transaction.attributes.category_name, transaction.attributes.source_name, transaction.attributes.destination_name].some((value) => value?.toLowerCase().includes(query));
    return matchesType && matchesSearch;
  }), [filter, query, transactions]);

  return <section aria-labelledby="transactions-title">
    <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between"><div><h2 id="transactions-title" className="display text-[30px] font-semibold tracking-[-.015em]">Transactions</h2><p className="mt-1 text-sm text-[var(--muted)]">Review and understand every movement recorded in Firefly.</p></div><label className="block w-full max-w-[320px]"><span className="sr-only">Search transactions</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search transactions" className="field" /></label></div>
    <div className="mb-4 flex flex-wrap gap-2">{(['all', 'withdrawal', 'deposit', 'transfer'] as const).map((type) => <button key={type} onClick={() => setFilter(type)} className={`rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition-colors ${filter === type ? 'border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]' : 'border-[var(--border)] text-[var(--fg-2)] hover:bg-[var(--surface)]'}`}>{type === 'all' ? 'All activity' : transactionTypeLabel(type)}</button>)}</div>
    {status === 'loading' ? <div className="rounded-[18px] border border-[var(--border-soft)] bg-[var(--surface-warm)] p-8 text-sm text-[var(--muted)]">Loading transactions…</div> : status === 'error' ? <div className="rounded-[18px] border border-red-200 bg-red-50 p-6 text-sm text-[var(--danger)]" role="alert">The transaction feed could not be loaded from Firefly.</div> : visible.length === 0 ? <div className="rounded-[18px] border border-[var(--border-soft)] bg-[var(--surface-warm)] p-8"><p className="font-mono text-[10px] font-semibold uppercase tracking-[.08em] text-[var(--meta)]">No matching activity</p><h3 className="display mt-4 text-[28px] font-semibold tracking-[-.015em]">Nothing to review yet.</h3><p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">Create a transaction from the new Ledger composer or adjust your search and filter.</p></div> : <div className="overflow-hidden rounded-[18px] border border-[var(--border-soft)]"><div className="hidden grid-cols-[minmax(0,1.5fr)_minmax(110px,1fr)_minmax(140px,1fr)_minmax(110px,1fr)] border-b border-[var(--border-soft)] bg-[var(--surface-warm)] px-5 py-3 font-mono text-[10px] font-semibold uppercase tracking-[.07em] text-[var(--meta)] sm:grid"><span>Transaction</span><span>Type</span><span>Date</span><span className="text-right">Amount</span></div><div className="divide-y divide-[var(--border-soft)]">{visible.map((transaction) => <button key={transaction.id} type="button" onClick={() => setSelected(transaction)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 px-5 py-4 text-left transition-colors hover:bg-[var(--surface-warm)] sm:grid-cols-[minmax(0,1.5fr)_minmax(110px,1fr)_minmax(140px,1fr)_minmax(110px,1fr)]"><span className="min-w-0"><span className="block truncate font-semibold">{transaction.attributes.description}</span><span className="mt-1 block truncate text-xs text-[var(--muted)]">{transaction.attributes.category_name || transaction.attributes.destination_name || 'Uncategorized'}</span></span><span className="text-xs text-[var(--muted)] sm:text-sm">{transactionTypeLabel(transaction.attributes.type)}</span><span className="hidden text-sm text-[var(--muted)] sm:block">{formatDate(transaction.attributes.date)}</span><span className={`text-right font-mono text-xs font-semibold ${transaction.attributes.type === 'deposit' ? 'text-[var(--success)]' : 'text-[var(--fg)]'}`}>{formatMoney(transaction)}</span></button>)}</div></div>}
    {selected && <div className="fixed inset-0 z-40 grid place-items-center bg-black/35 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="w-full max-w-[560px] rounded-[22px] bg-[var(--bg)] p-6 shadow-2xl sm:p-8" role="dialog" aria-modal="true" aria-labelledby="transaction-detail-title"><div className="flex items-start justify-between gap-4"><div><p className="font-mono text-[10px] font-semibold uppercase tracking-[.08em] text-[var(--meta)]">Transaction detail</p><h3 id="transaction-detail-title" className="display mt-2 text-[30px] font-semibold tracking-[-.015em]">{selected.attributes.description}</h3></div><button onClick={() => setSelected(null)} aria-label="Close transaction detail" className="grid size-9 place-items-center rounded-full border border-[var(--border)] text-lg text-[var(--muted)] hover:bg-[var(--surface)]">×</button></div><div className="mt-7 grid gap-4 sm:grid-cols-2"><div><p className="label">Amount</p><p className="mt-1 font-mono text-lg font-semibold">{formatMoney(selected)}</p></div><div><p className="label">Type</p><p className="mt-1 text-sm">{transactionTypeLabel(selected.attributes.type)}</p></div><div><p className="label">Date</p><p className="mt-1 text-sm">{formatDate(selected.attributes.date)}</p></div><div><p className="label">Category</p><p className="mt-1 text-sm">{selected.attributes.category_name || 'Uncategorized'}</p></div><div><p className="label">From</p><p className="mt-1 text-sm">{selected.attributes.source_name || '—'}</p></div><div><p className="label">To</p><p className="mt-1 text-sm">{selected.attributes.destination_name || '—'}</p></div></div>{selected.attributes.notes && <div className="mt-6 border-t border-[var(--border-soft)] pt-5"><p className="label">Notes</p><p className="mt-1 text-sm leading-6 text-[var(--muted)]">{selected.attributes.notes}</p></div>}</section></div>}
  </section>;
}

export function App() {
  const [active, setActive] = useState('Overview');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [backend, setBackend] = useState('Firefly III');
  const [menuOpen, setMenuOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(false);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [accountFilter, setAccountFilter] = useState<'all' | 'asset' | 'expense' | 'revenue' | 'liability'>('all');
  const [accountComposerOpen, setAccountComposerOpen] = useState(false);
  const [currencies, setCurrencies] = useState<{ id: string; attributes: { code: string; name: string; symbol: string; enabled: boolean; primary: boolean } }[]>([]);
  const [currenciesLoading, setCurrenciesLoading] = useState(false);
  const [accountForm, setAccountForm] = useState(initialAccountForm);
  const [accountFormError, setAccountFormError] = useState<string | null>(null);
  const [accountSubmitting, setAccountSubmitting] = useState(false);
  const [transactionForm, setTransactionForm] = useState(initialTransactionForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadDashboard = useCallback(() => {
    setStatus('loading');
    Promise.all([getTransactions(), getBackendName()])
      .then(([items, name]) => { setTransactions(items); setBackend(name); setStatus('ready'); })
      .catch(() => setStatus('error'));
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const loadAccounts = useCallback(() => {
    setAccountsLoading(true);
    setAccountsError(null);
    getAccounts()
      .then(setAccounts)
      .catch((error: unknown) => setAccountsError(error instanceof Error ? error.message : 'Unable to load Firefly accounts.'))
      .finally(() => setAccountsLoading(false));
  }, []);

  useEffect(() => {
    if (active === 'Accounts' || composerOpen) loadAccounts();
  }, [active, composerOpen, loadAccounts]);

  useEffect(() => {
    if (!accountComposerOpen || currencies.length > 0) return;
    setCurrenciesLoading(true);
    getCurrencies()
      .then((items) => {
        setCurrencies(items);
        setAccountForm((current) => ({ ...current, currencyCode: current.currencyCode || items.find((item) => item.attributes.primary)?.attributes.code || items[0]?.attributes.code || '' }));
      })
      .catch((error: unknown) => setAccountFormError(error instanceof Error ? error.message : 'Unable to load Firefly currencies.'))
      .finally(() => setCurrenciesLoading(false));
  }, [accountComposerOpen, currencies.length]);

  const openComposer = () => {
    setTransactionForm(initialTransactionForm);
    setFormError(null);
    setComposerOpen(true);
  };

  const closeComposer = () => {
    if (!submitting) setComposerOpen(false);
  };

  const openAccountComposer = () => {
    setAccountForm({ ...initialAccountForm, currencyCode: currencies.find((item) => item.attributes.primary)?.attributes.code || currencies[0]?.attributes.code || '' });
    setAccountFormError(null);
    setAccountComposerOpen(true);
  };

  const closeAccountComposer = () => {
    if (!accountSubmitting) setAccountComposerOpen(false);
  };

  const submitAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAccountFormError(null);
    if (!accountForm.name.trim()) {
      setAccountFormError('Give the account a name.');
      return;
    }
    if (accountForm.openingBalance && Number.isNaN(Number(accountForm.openingBalance))) {
      setAccountFormError('Opening balance must be a valid number.');
      return;
    }
    if (!accountForm.currencyCode) {
      setAccountFormError('Choose a currency.');
      return;
    }
    if (accountForm.type === 'asset' && !accountForm.accountRole) {
      setAccountFormError('Choose an asset account role.');
      return;
    }

    setAccountSubmitting(true);
    try {
      const selectedCurrency = currencies.find((currency) => currency.attributes.code === accountForm.currencyCode);
      if (selectedCurrency && !selectedCurrency.attributes.enabled) await enableCurrency(selectedCurrency.attributes.code);
      await createAccount(accountForm);
      setAccountComposerOpen(false);
      loadAccounts();
    } catch (error: unknown) {
      setAccountFormError(error instanceof Error ? error.message : 'Firefly could not save this account.');
    } finally {
      setAccountSubmitting(false);
    }
  };

  const sourceAccounts = accounts.filter((account) => transactionForm.type === 'deposit'
    ? account.attributes.type === 'revenue'
    : ['asset', 'cash', 'liability', 'loan', 'debt', 'mortgage'].includes(account.attributes.type));
  const destinationAccounts = accounts.filter((account) => transactionForm.type === 'withdrawal'
    ? account.attributes.type === 'expense'
    : ['asset', 'cash', 'liability', 'loan', 'debt', 'mortgage'].includes(account.attributes.type));
  const visibleAccounts = accountFilter === 'all' ? accounts : accounts.filter((account) => account.attributes.type === accountFilter);

  const submitTransaction = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    if (!transactionForm.description.trim() || !transactionForm.amount || Number(transactionForm.amount) <= 0) {
      setFormError('Add a description and a positive amount.');
      return;
    }
    if (!transactionForm.sourceId || !transactionForm.destinationId) {
      setFormError('Choose both accounts before saving the transaction.');
      return;
    }

    setSubmitting(true);
    try {
      await createTransaction(transactionForm);
      setComposerOpen(false);
      loadDashboard();
    } catch (error: unknown) {
      setFormError(error instanceof Error ? error.message : 'Firefly could not save this transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const spent = useMemo(() => transactions.filter((item) => item.attributes.type === 'withdrawal').reduce((total, item) => total + Number(item.attributes.amount), 0), [transactions]);
  const title = active === 'Overview' ? 'Make every decision feel considered.' : active;
  const subtitle = active === 'Overview'
    ? 'A quiet daily view for balances, planned spending, and the next actions that matter.'
    : active === 'Accounts'
      ? 'Your accounts, balances, and currencies—managed directly from the new Ledger workspace.'
      : active === 'Transactions'
        ? 'Review and understand every movement recorded in Firefly.'
      : 'This section is ready to be connected to its Firefly III API resource.';

  return <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)]">
    <div className="lg:grid lg:grid-cols-[258px_minmax(0,1fr)]">
      {menuOpen && <button className="fixed inset-0 z-20 bg-black/25 lg:hidden" onClick={() => setMenuOpen(false)} aria-label="Close navigation" />}
      <aside className={`fixed inset-y-0 left-0 z-30 w-[284px] overflow-y-auto border-r border-[var(--border-soft)] bg-[var(--surface-warm)] px-3.5 py-6 transition-transform lg:sticky lg:w-auto lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="display mb-7 flex items-center gap-2.5 px-2 text-[21px] font-semibold tracking-[-.015em]"><span className="grid size-[26px] place-items-center rounded-[9px] bg-[var(--fg)] font-mono text-xs text-[var(--bg)]">L</span>Ledger</div>
        <nav aria-label="Primary navigation">
          {navigation.map(([group, items]) => <div key={group}>
            <p className="mb-1.5 mt-5 px-2.5 font-mono text-[10px] font-semibold uppercase tracking-[.08em] text-[var(--meta)]">{group}</p>
            {items.map((item) => <button key={item} onClick={() => { setActive(item); setMenuOpen(false); }} className={`flex min-h-[38px] w-full items-center rounded-lg px-2.5 text-left text-sm transition-colors hover:bg-[var(--surface)] hover:text-[var(--fg)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color-mix(in_oklab,var(--accent),transparent_65%)] ${active === item ? 'bg-[var(--fg)] text-[var(--bg)]' : 'text-[var(--fg-2)]'}`}>{item}</button>)}
          </div>)}
        </nav>
        <div className="mx-2 mt-6 rounded-xl border border-[var(--border-soft)] bg-[var(--bg)] p-3">
          <p className="flex items-center gap-2 text-xs font-semibold before:size-1.5 before:rounded-full before:bg-[var(--success)] before:content-['']">{status === 'ready' ? backend : 'Backend connection'}</p>
          <p className="mt-1 text-[11px] leading-[1.35] text-[var(--muted)]">API credentials stay server-side. The browser only calls this app’s same-origin proxy.</p>
        </div>
      </aside>

      <main className="min-w-0 px-4 pb-20 pt-4 sm:px-7 lg:px-12 lg:pt-6">
        <header className="mx-auto flex max-w-[1420px] items-center justify-between gap-3">
          <button onClick={() => setMenuOpen(true)} className="grid size-10 place-items-center rounded-full border border-[var(--border)] text-lg lg:hidden" aria-label="Open navigation">☰</button>
          <p className="text-xs text-[var(--muted)] sm:text-sm">Personal ledger <span aria-hidden="true">/</span> <b className="font-semibold text-[var(--fg)]">{active}</b></p>
          {active === 'Accounts' ? <button onClick={openAccountComposer} className="min-h-[42px] rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-on)] transition-colors hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color-mix(in_oklab,var(--accent),transparent_65%)]">New account</button> : <button onClick={openComposer} className="min-h-[42px] rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-on)] transition-colors hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[color-mix(in_oklab,var(--accent),transparent_65%)]">Add transaction</button>}
        </header>
        <div className="mx-auto mt-9 max-w-[1420px]">
          <section>
            <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div><h1 className="display max-w-3xl text-[clamp(36px,4vw,56px)] font-semibold leading-[1.05] tracking-[-.015em]">{title}</h1><p className="mt-2 max-w-xl text-[17px] leading-[1.47] text-[var(--muted)]">{subtitle}</p></div>
              <span className="rounded-lg border border-[var(--border)] px-3 py-2.5 text-sm text-[var(--fg-2)]">This month</span>
            </div>
            {active === 'Overview' ? <>
              <div className="grid gap-3.5 md:grid-cols-3">
                <article className="min-h-[156px] rounded-[18px] bg-[var(--fg)] p-5 text-[var(--bg)]"><p className="font-mono text-[11px] uppercase tracking-[.06em] text-[var(--border)]">API status</p><strong className="display mt-7 block text-[32px] tracking-[-.015em]">{status === 'ready' ? 'Connected' : status === 'loading' ? 'Connecting…' : 'Needs setup'}</strong><p className="mt-2 text-xs text-[var(--border)]">{status === 'ready' ? 'Live transactions loaded' : 'Check the server-side token and API URL'}</p></article>
                <article className="min-h-[156px] rounded-[18px] border border-[var(--border-soft)] p-5"><p className="font-mono text-[11px] uppercase tracking-[.06em] text-[var(--muted)]">Transactions loaded</p><strong className="display mt-7 block text-[32px] tracking-[-.015em]">{status === 'ready' ? transactions.length : '—'}</strong><p className="mt-2 text-xs text-[var(--muted)]">Latest records from Firefly</p></article>
                <article className="min-h-[156px] rounded-[18px] border border-[var(--border-soft)] p-5"><p className="font-mono text-[11px] uppercase tracking-[.06em] text-[var(--muted)]">Recent outflow</p><strong className="display mt-7 block text-[32px] tracking-[-.015em]">{status === 'ready' ? `$${spent.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}</strong><p className="mt-2 text-xs text-[var(--muted)]">Across currently loaded records</p></article>
              </div>
              <section className="mt-3.5 overflow-hidden rounded-[18px] border border-[var(--border-soft)]">
                <div className="flex items-start justify-between gap-3 px-5 pb-3.5 pt-5"><div><h2 className="display text-[21px] font-semibold tracking-[-.01em]">Recent activity</h2><p className="mt-1 text-xs text-[var(--muted)]">Live data from the Firefly III API.</p></div></div>
                {status === 'error' ? <div className="border-t border-[var(--border-soft)] px-5 py-8 text-sm text-[var(--muted)]">The UI is running, but it cannot reach Firefly yet. Set <code className="rounded bg-[var(--surface)] px-1.5 py-0.5 text-[var(--fg-2)]">FIREFLY_ACCESS_TOKEN</code> in <code className="rounded bg-[var(--surface)] px-1.5 py-0.5 text-[var(--fg-2)]">deploy/.env</code>, then restart the stack.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] border-collapse text-left text-[13px]"><thead><tr className="border-y border-[var(--border-soft)] font-mono text-[10px] uppercase tracking-[.07em] text-[var(--meta)]"><th className="px-5 py-3 font-semibold">Transaction</th><th className="px-5 py-3 font-semibold">Category</th><th className="px-5 py-3 font-semibold">Date</th><th className="px-5 py-3 text-right font-semibold">Amount</th></tr></thead><tbody>{transactions.map((item) => <tr key={item.id} className="border-b border-[var(--border-soft)] last:border-0"><td className="px-5 py-4 font-semibold">{item.attributes.description}</td><td className="px-5 py-4 text-[var(--muted)]">{item.attributes.category_name ?? 'Uncategorized'}</td><td className="px-5 py-4 text-[var(--muted)]">{formatDate(item.attributes.date)}</td><td className={`px-5 py-4 text-right font-mono text-xs font-semibold ${item.attributes.type === 'deposit' ? 'text-[var(--success)]' : 'text-[var(--fg)]'}`}>{formatMoney(item)}</td></tr>)}</tbody></table></div>}
              </section>
            </> : active === 'Transactions' ? <TransactionsWorkspace transactions={transactions} status={status} /> : active === 'Accounts' ? <section aria-labelledby="accounts-title">
              <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><h2 id="accounts-title" className="display text-[30px] font-semibold tracking-[-.015em]">Accounts</h2><p className="mt-1 text-sm text-[var(--muted)]">Your Firefly accounts, balances, and currencies in one quiet workspace.</p></div><div className="flex flex-wrap gap-2">{(['all', 'asset', 'expense', 'revenue', 'liability'] as const).map((filter) => <button key={filter} onClick={() => setAccountFilter(filter)} className={`rounded-lg border px-3 py-2 text-xs font-semibold capitalize transition-colors ${accountFilter === filter ? 'border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]' : 'border-[var(--border)] text-[var(--fg-2)] hover:bg-[var(--surface)]'}`}>{filter}</button>)}</div></div>
              {accountsError ? <div className="rounded-[18px] border border-red-200 bg-red-50 p-6 text-sm text-[var(--danger)]" role="alert">{accountsError}</div> : accountsLoading ? <div className="rounded-[18px] border border-[var(--border-soft)] bg-[var(--surface-warm)] p-8 text-sm text-[var(--muted)]">Loading accounts…</div> : visibleAccounts.length === 0 ? <div className="rounded-[18px] border border-[var(--border-soft)] bg-[var(--surface-warm)] p-8"><p className="font-mono text-[10px] font-semibold uppercase tracking-[.08em] text-[var(--meta)]">{accounts.length === 0 ? 'Start here' : 'No matches'}</p><h3 className="display mt-4 text-[28px] font-semibold tracking-[-.015em]">{accounts.length === 0 ? 'Create your first account.' : 'No accounts match this filter.'}</h3><p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">{accounts.length === 0 ? 'Add an asset account for a bank or wallet, then add expense and revenue accounts as you begin recording activity.' : 'Try another account type or create a new account.'}</p>{accounts.length === 0 && <button onClick={openAccountComposer} className="mt-5 rounded-lg bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-on)]">Create account</button>}</div> : <div className="overflow-hidden rounded-[18px] border border-[var(--border-soft)]"><div className="grid grid-cols-[minmax(0,1.8fr)_minmax(120px,1fr)_minmax(110px,1fr)_minmax(120px,1fr)] border-b border-[var(--border-soft)] bg-[var(--surface-warm)] px-5 py-3 font-mono text-[10px] font-semibold uppercase tracking-[.07em] text-[var(--meta)]"><span>Account</span><span>Type</span><span>Currency</span><span className="text-right">Balance</span></div>{visibleAccounts.map((account) => <div key={account.id} className="grid grid-cols-[minmax(0,1.8fr)_minmax(120px,1fr)_minmax(110px,1fr)_minmax(120px,1fr)] items-center border-b border-[var(--border-soft)] px-5 py-4 text-sm last:border-0"><div className="min-w-0"><p className="truncate font-semibold">{account.attributes.name}</p><p className="mt-1 text-xs text-[var(--muted)]">{account.attributes.account_role === 'ccAsset' ? 'Credit card' : account.attributes.account_role === 'defaultAsset' ? 'Primary asset' : 'Firefly account'}</p></div><span className="capitalize text-[var(--muted)]">{account.attributes.type}</span><span className="text-[var(--muted)]">{account.attributes.currency_code || '—'}</span><span className="text-right font-mono text-xs font-semibold">{account.attributes.current_balance ? `${account.attributes.currency_symbol || ''}${Number(account.attributes.current_balance).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}</span></div>)}</div>}
            </section> : <section className="rounded-[18px] border border-[var(--border-soft)] bg-[var(--surface-warm)] p-7"><p className="font-mono text-[11px] uppercase tracking-[.06em] text-[var(--meta)]">Implementation queue</p><h2 className="display mt-6 max-w-2xl text-[32px] font-semibold leading-[1.08] tracking-[-.015em]">{active} is mapped into the new information architecture.</h2><p className="mt-3 max-w-xl text-[15px] leading-[1.47] text-[var(--muted)]">This route is the next feature module. Its components will call the matching Firefly III API resource through the same server-side boundary.</p></section>}
          </section>
        </div>
      </main>
    </div>
    {composerOpen && <div className="fixed inset-0 z-40 grid place-items-center bg-black/35 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeComposer(); }}>
      <section className="max-h-[calc(100vh-2rem)] w-full max-w-[620px] overflow-y-auto rounded-[22px] bg-[var(--bg)] p-6 shadow-2xl sm:p-8" role="dialog" aria-modal="true" aria-labelledby="transaction-dialog-title">
        <div className="flex items-start justify-between gap-4">
          <div><p className="font-mono text-[10px] font-semibold uppercase tracking-[.08em] text-[var(--meta)]">Firefly III transaction</p><h2 id="transaction-dialog-title" className="display mt-2 text-[30px] font-semibold tracking-[-.015em]">Add transaction</h2><p className="mt-2 text-sm text-[var(--muted)]">Create one balanced transaction through the Firefly API.</p></div>
          <button onClick={closeComposer} aria-label="Close transaction form" className="grid size-9 place-items-center rounded-full border border-[var(--border)] text-lg text-[var(--muted)] hover:bg-[var(--surface)]">×</button>
        </div>
        {accountsLoading ? <p className="mt-8 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-warm)] p-4 text-sm text-[var(--muted)]">Loading Firefly accounts…</p> : accountsError ? <p className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[var(--danger)]">{accountsError}</p> : accounts.length === 0 ? <div className="mt-8 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-warm)] p-5"><h3 className="font-semibold">Create accounts first</h3><p className="mt-2 text-sm leading-6 text-[var(--muted)]">Firefly has no financial accounts yet. Create at least one asset account and one expense or revenue account in Firefly III before adding a transaction.</p><a className="mt-4 inline-flex text-sm font-semibold text-[var(--accent)] hover:underline" href="http://localhost:8080/accounts/create" target="_blank" rel="noreferrer">Open Firefly account setup ↗</a></div> : <form className="mt-7 space-y-5" onSubmit={submitTransaction}>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="sm:col-span-1"><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Type</span><select value={transactionForm.type} onChange={(event) => setTransactionForm({ ...transactionForm, type: event.target.value as TransactionType, sourceId: '', destinationId: '' })} className="field"><option value="withdrawal">Withdrawal</option><option value="deposit">Deposit</option><option value="transfer">Transfer</option></select></label>
            <label className="sm:col-span-2"><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Date</span><input required type="date" value={transactionForm.date} onChange={(event) => setTransactionForm({ ...transactionForm, date: event.target.value })} className="field" /></label>
          </div>
          <label className="block"><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Description</span><input required autoFocus value={transactionForm.description} onChange={(event) => setTransactionForm({ ...transactionForm, description: event.target.value })} placeholder="e.g. Groceries" className="field" /></label>
          <label className="block"><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Amount</span><input required min="0.01" step="0.01" type="number" inputMode="decimal" value={transactionForm.amount} onChange={(event) => setTransactionForm({ ...transactionForm, amount: event.target.value })} placeholder="0.00" className="field" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Source account</span><select required value={transactionForm.sourceId} onChange={(event) => setTransactionForm({ ...transactionForm, sourceId: event.target.value })} className="field"><option value="">Choose an account</option>{sourceAccounts.map((account) => <option key={account.id} value={account.id}>{accountLabel(account)}</option>)}</select>{sourceAccounts.length === 0 && <span className="mt-1 block text-xs text-[var(--muted)]">No compatible {transactionForm.type === 'deposit' ? 'revenue' : 'asset'} accounts found.</span>}</label>
            <label><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Destination account</span><select required value={transactionForm.destinationId} onChange={(event) => setTransactionForm({ ...transactionForm, destinationId: event.target.value })} className="field"><option value="">Choose an account</option>{destinationAccounts.map((account) => <option key={account.id} value={account.id}>{accountLabel(account)}</option>)}</select>{destinationAccounts.length === 0 && <span className="mt-1 block text-xs text-[var(--muted)]">No compatible {transactionForm.type === 'withdrawal' ? 'expense' : 'asset'} accounts found.</span>}</label>
          </div>
          {formError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-[var(--danger)]" role="alert">{formError}</p>}
          <div className="flex justify-end gap-3 border-t border-[var(--border-soft)] pt-5"><button type="button" onClick={closeComposer} className="min-h-[42px] rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--fg-2)] hover:bg-[var(--surface)]">Cancel</button><button type="submit" disabled={submitting || sourceAccounts.length === 0 || destinationAccounts.length === 0} className="min-h-[42px] rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-on)] disabled:cursor-not-allowed disabled:opacity-45">{submitting ? 'Saving…' : 'Save transaction'}</button></div>
        </form>}
      </section>
    </div>}
    {accountComposerOpen && <div className="fixed inset-0 z-40 grid place-items-center bg-black/35 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeAccountComposer(); }}>
      <section className="max-h-[calc(100vh-2rem)] w-full max-w-[620px] overflow-y-auto rounded-[22px] bg-[var(--bg)] p-6 shadow-2xl sm:p-8" role="dialog" aria-modal="true" aria-labelledby="account-dialog-title">
        <div className="flex items-start justify-between gap-4">
          <div><p className="font-mono text-[10px] font-semibold uppercase tracking-[.08em] text-[var(--meta)]">Firefly III account</p><h2 id="account-dialog-title" className="display mt-2 text-[30px] font-semibold tracking-[-.015em]">New account</h2><p className="mt-2 text-sm text-[var(--muted)]">Create a real Firefly account without leaving Ledger.</p></div>
          <button onClick={closeAccountComposer} aria-label="Close account form" className="grid size-9 place-items-center rounded-full border border-[var(--border)] text-lg text-[var(--muted)] hover:bg-[var(--surface)]">×</button>
        </div>
        {currenciesLoading ? <p className="mt-8 rounded-xl border border-[var(--border-soft)] bg-[var(--surface-warm)] p-4 text-sm text-[var(--muted)]">Loading currencies…</p> : currencies.length === 0 ? <p className="mt-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[var(--danger)]" role="alert">No enabled Firefly currencies are available.</p> : <form className="mt-7 space-y-5" onSubmit={submitAccount}>
          <label className="block"><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Account name</span><input required autoFocus value={accountForm.name} onChange={(event) => setAccountForm({ ...accountForm, name: event.target.value })} placeholder="e.g. Main checking" className="field" /></label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Account type</span><select value={accountForm.type} onChange={(event) => setAccountForm({ ...accountForm, type: event.target.value as typeof accountForm.type, accountRole: event.target.value === 'asset' ? accountForm.accountRole || 'defaultAsset' : accountForm.accountRole })} className="field"><option value="asset">Asset · bank or wallet</option><option value="expense">Expense · spending category</option><option value="revenue">Revenue · income source</option><option value="liability">Liability · debt or card</option></select></label>
            <label><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Currency</span><select required value={accountForm.currencyCode} onChange={(event) => setAccountForm({ ...accountForm, currencyCode: event.target.value })} className="field"><option value="">Choose a currency</option>{currencies.map((currency) => <option key={currency.id} value={currency.attributes.code}>{currency.attributes.code} · {currency.attributes.name}{currency.attributes.enabled ? '' : ' · enable on save'}</option>)}</select>{currencies.find((currency) => currency.attributes.code === accountForm.currencyCode)?.attributes.enabled === false && <span className="mt-1 block text-xs text-[var(--muted)]">This currency is currently disabled; saving will enable it in Firefly.</span>}</label>
          </div>
          {accountForm.type === 'asset' && <label className="block"><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Asset role</span><select required value={accountForm.accountRole} onChange={(event) => setAccountForm({ ...accountForm, accountRole: event.target.value as typeof accountForm.accountRole })} className="field"><option value="defaultAsset">Default asset · bank account</option><option value="sharedAsset">Shared asset · shared account</option><option value="savingAsset">Savings asset · savings account</option><option value="cashWalletAsset">Cash wallet · physical cash</option></select><span className="mt-1 block text-xs text-[var(--muted)]">Firefly uses this role to classify how the asset account behaves.</span></label>}
          <div className="grid gap-4 sm:grid-cols-2">
            <label><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Opening balance <span className="font-normal text-[var(--muted)]">optional</span></span><input min="0" step="0.01" type="number" inputMode="decimal" value={accountForm.openingBalance} onChange={(event) => setAccountForm({ ...accountForm, openingBalance: event.target.value })} placeholder="0.00" className="field" /></label>
            <label><span className="mb-2 block text-xs font-semibold text-[var(--fg-2)]">Balance date</span><input required type="date" value={accountForm.openingBalanceDate} onChange={(event) => setAccountForm({ ...accountForm, openingBalanceDate: event.target.value })} className="field" /></label>
          </div>
          {accountFormError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-[var(--danger)]" role="alert">{accountFormError}</p>}
          <div className="flex justify-end gap-3 border-t border-[var(--border-soft)] pt-5"><button type="button" onClick={closeAccountComposer} className="min-h-[42px] rounded-lg border border-[var(--border)] px-4 text-sm font-semibold text-[var(--fg-2)] hover:bg-[var(--surface)]">Cancel</button><button type="submit" disabled={accountSubmitting || !accountForm.currencyCode} className="min-h-[42px] rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-on)] disabled:cursor-not-allowed disabled:opacity-45">{accountSubmitting ? 'Creating…' : 'Create account'}</button></div>
        </form>}
      </section>
    </div>}
  </div>;
}
