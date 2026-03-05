export interface Product {
  id?: number;
  name: string;
  price: number;
  stock: number;
}

export interface Transaction {
  id?: number;
  total: number;
  payment_method: string;
  amount_received?: number;
  change_amount?: number;
  created_at: number;
}

export interface TransactionItem {
  id?: number;
  transaction_id: number;
  product_id: number;
  name: string;
  quantity: number;
  price: number;
}

export interface CartItem extends Product {
  quantity: number;
}
