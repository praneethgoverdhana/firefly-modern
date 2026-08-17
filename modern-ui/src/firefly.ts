type TransactionJournal = {
  transaction_journal_id: string;
  date: string;
  description: string;
  amount: string;
  currency_symbol: string;
  category_name: string | null;
  source_name?: string | null;
  destination_name?: string | null;
  notes?: string | null;
  type: 'withdrawal' | 'deposit' | 'transfer';
};

type TransactionGroup = {
  id: string;
  attributes: { transactions: TransactionJournal[] };
};

export type Transaction = { id: string; attributes: TransactionJournal };

export type Account = {
  id: string;
  attributes: {
    name: string;
    type: string;
    currency_symbol?: string;
    currency_code?: string;
    current_balance?: string;
    current_balance_date?: string;
    account_role?: string | null;
  };
};

export type Currency = {
  id: string;
  attributes: {
    code: string;
    name: string;
    symbol: string;
    enabled: boolean;
    primary: boolean;
  };
};

type ApiList<T> = { data: T[] };

export async function getTransactions(): Promise<Transaction[]> {
  const response = await fetch('/api/v1/transactions?limit=50', { headers: { Accept: 'application/vnd.api+json' } });
  if (!response.ok) throw new Error(`Firefly API returned ${response.status}`);
  const groups = (await response.json() as ApiList<TransactionGroup>).data;
  return groups.flatMap((group) => group.attributes.transactions.map((transaction) => ({
    id: `${group.id}-${transaction.transaction_journal_id}`,
    attributes: transaction
  })));
}

export async function getBackendName(): Promise<string> {
  const response = await fetch('/api/v1/about', { headers: { Accept: 'application/vnd.api+json' } });
  if (!response.ok) throw new Error(`Firefly API returned ${response.status}`);
  const result = await response.json() as { data?: { attributes?: { version?: string } } };
  return result.data?.attributes?.version ? `Firefly III ${result.data.attributes.version}` : 'Firefly III';
}

export async function getAccounts(): Promise<Account[]> {
  const response = await fetch('/api/v1/accounts?limit=100', { headers: { Accept: 'application/vnd.api+json' } });
  if (!response.ok) throw new Error(`Firefly API returned ${response.status}`);
  const systemAccountTypes = new Set(['initial-balance', 'reconciliation', 'import']);
  return (await response.json() as ApiList<Account>).data.filter((account) => !systemAccountTypes.has(account.attributes.type));
}

export async function getCurrencies(): Promise<Currency[]> {
  const response = await fetch('/api/v1/currencies?limit=100', { headers: { Accept: 'application/vnd.api+json' } });
  if (!response.ok) throw new Error(`Firefly API returned ${response.status}`);
  return (await response.json() as ApiList<Currency>).data;
}

export async function enableCurrency(code: string): Promise<void> {
  const response = await fetch(`/api/v1/currencies/${encodeURIComponent(code)}/enable`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({})
  });
  if (!response.ok) throw new Error(`Unable to enable ${code} in Firefly (HTTP ${response.status}).`);
}

export type NewAccount = {
  name: string;
  type: 'asset' | 'expense' | 'revenue' | 'liability';
  currencyCode: string;
  accountRole?: 'defaultAsset' | 'sharedAsset' | 'savingAsset' | 'cashWalletAsset';
  openingBalance: string;
  openingBalanceDate: string;
};

export async function createAccount(account: NewAccount): Promise<void> {
  const response = await fetch('/api/v1/accounts', {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      name: account.name.trim(),
      type: account.type,
      currency_code: account.currencyCode,
      ...(account.type === 'asset' ? { account_role: account.accountRole ?? 'defaultAsset' } : {}),
      opening_balance: account.openingBalance || '0',
      opening_balance_date: account.openingBalanceDate,
      active: true,
      include_net_worth: true
    })
  });

  if (response.ok) return;

  const payload = await response.json().catch(() => null) as { message?: string; errors?: Record<string, string[]> } | null;
  const validationMessage = payload?.errors ? Object.values(payload.errors).flat().join(' ') : undefined;
  throw new Error(validationMessage ?? payload?.message ?? `Firefly API returned ${response.status}`);
}

export type NewTransaction = {
  type: 'withdrawal' | 'deposit' | 'transfer';
  date: string;
  amount: string;
  description: string;
  sourceId: string;
  destinationId: string;
};

export async function createTransaction(transaction: NewTransaction): Promise<void> {
  const response = await fetch('/api/v1/transactions', {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.api+json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      transactions: [{
        type: transaction.type,
        date: transaction.date,
        amount: transaction.amount,
        description: transaction.description,
        source_id: transaction.sourceId,
        destination_id: transaction.destinationId
      }]
    })
  });

  if (response.ok) return;

  const payload = await response.json().catch(() => null) as { message?: string; errors?: Record<string, string[]> } | null;
  const validationMessage = payload?.errors ? Object.values(payload.errors).flat().join(' ') : undefined;
  throw new Error(validationMessage ?? payload?.message ?? `Firefly API returned ${response.status}`);
}
