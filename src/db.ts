import Dexie, { type EntityTable } from 'dexie';
import { Product, Transaction, TransactionItem } from './types';

export const db = new Dexie('SmartPOS_DB') as Dexie & {
  products: EntityTable<Product, 'id'>;
  transactions: EntityTable<Transaction, 'id'>;
  transactionItems: EntityTable<TransactionItem, 'id'>;
};

db.version(1).stores({
  products: '++id, name',
  transactions: '++id, created_at',
  transactionItems: '++id, transaction_id, product_id'
});

// Initial Data
db.on('populate', () => {
  db.products.bulkAdd([
    { name: "Kopi Susu Gula Aren", price: 18000, stock: 50 },
    { name: "Teh Tarik Spesial", price: 12000, stock: 100 },
    { name: "Roti Bakar Cokelat", price: 15000, stock: 30 },
    { name: "Pisang Goreng Keju", price: 10000, stock: 40 },
    { name: "Nasi Goreng Ayam", price: 25000, stock: 25 },
    { name: "Air Mineral 600ml", price: 5000, stock: 200 }
  ]);
});
