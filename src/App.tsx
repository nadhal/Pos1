/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { 
  Plus, 
  Minus, 
  Trash2, 
  Search, 
  ShoppingCart, 
  Package, 
  Settings, 
  Printer, 
  CreditCard, 
  Banknote, 
  X, 
  Check,
  ChevronRight,
  History,
  LayoutGrid,
  List,
  ArrowLeft
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { useLiveQuery } from 'dexie-react-hooks';

// Local Imports
import { db } from './db';
import { printer } from './services/printer';
import { cn, formatCurrency } from './utils/format';
import { Product, Transaction, CartItem } from './types';

// --- Components ---

export default function App() {
  const [view, setView] = useState<'pos' | 'products' | 'history'>('pos');
  const products = useLiveQuery(() => db.products.toArray()) || [];
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'qris' | null>(null);
  const [cashReceived, setCashReceived] = useState<string>('');
  const [isPrinting, setIsPrinting] = useState(false);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);

  const filteredProducts = useMemo(() => {
    return products.filter(p => 
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.category?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [products, searchQuery]);

  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(item => item.id === product.id);
      if (existing) {
        return prev.map(item => 
          item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...prev, { ...product, quantity: 1 }];
    });
  };

  const removeFromCart = (productId: number) => {
    setCart(prev => prev.filter(item => item.id !== productId));
  };

  const updateQuantity = (productId: number, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id === productId) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const cartTotal = useMemo(() => {
    return cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  }, [cart]);

  const handleCheckout = async () => {
    const change = paymentMethod === 'cash' ? (Number(cashReceived) - cartTotal) : 0;
    
    try {
      const transactionId = await db.transaction('rw', [db.transactions, db.transactionItems, db.products], async () => {
        const txId = await db.transactions.add({
          total: cartTotal,
          payment_method: paymentMethod!,
          amount_received: paymentMethod === 'cash' ? Number(cashReceived) : cartTotal,
          change_amount: change,
          created_at: Date.now()
        });

        for (const item of cart) {
          await db.transactionItems.add({
            transaction_id: txId as number,
            product_id: item.id!,
            name: item.name,
            quantity: item.quantity,
            price: item.price
          });

          // Update stock
          const product = await db.products.get(item.id!);
          if (product) {
            await db.products.update(item.id!, { stock: product.stock - item.quantity });
          }
        }
        return txId;
      });

      const now = new Date();
      const tgl = now.toLocaleDateString('id-ID');
      const jam = now.toLocaleTimeString('id-ID');

      // Print receipt if connected
      if (printer.isConnected()) {
        const line = (label: string, value: string) => {
          const totalWidth = 32;
          const spaceCount = totalWidth - label.length - value.length;
          return label + (spaceCount > 0 ? ' '.repeat(spaceCount) : ' ') + value;
        };

        const receiptText = `
      SMART POS
    Jl. Contoh No. 123

--------------------------------
Tgl: ${tgl}
Jam: ${jam}
No : #${transactionId}
--------------------------------
${cart.map(item => `${item.name}\n${line(`${item.quantity} x ${formatCurrency(item.price)}`, formatCurrency(item.price * item.quantity))}`).join('\n')}

--------------------------------
Pembayaran: ${paymentMethod === 'qris' ? 'QRIS' : 'TUNAI'}
${line('Harga', formatCurrency(cartTotal))}
${line('Payment', formatCurrency(paymentMethod === 'cash' ? Number(cashReceived) : cartTotal))}
${line('Kembalian', formatCurrency(change))}
--------------------------------
      Terima Kasih
    Selamat Belanja Kembali


--------------------------------
`.trim();
        await printer.print(receiptText);
      }

      setCart([]);
      setIsCheckoutOpen(false);
      setPaymentMethod(null);
      setCashReceived('');
      alert('Transaksi Berhasil!');
    } catch (error) {
      console.error('Transaction failed:', error);
      alert('Gagal memproses transaksi.');
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;

    try {
      if (editingProduct.id) {
        await db.products.update(editingProduct.id, editingProduct);
      } else {
        await db.products.add(editingProduct as Product);
      }
      setIsProductModalOpen(false);
      setEditingProduct(null);
    } catch (error) {
      console.error('Save product failed:', error);
    }
  };

  const handleDeleteProduct = async (id: number) => {
    if (!confirm('Hapus produk ini?')) return;
    try {
      await db.products.delete(id);
    } catch (error) {
      console.error('Delete product failed:', error);
    }
  };

  const connectPrinter = async () => {
    setIsPrinting(true);
    const success = await printer.connect();
    setIsPrinting(false);
    if (success) alert('Printer Terhubung!');
    else alert('Gagal menghubungkan printer.');
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1C1E] font-sans selection:bg-indigo-100">
      {/* Sidebar Navigation */}
      <nav className="fixed left-0 top-0 h-full w-20 bg-white border-r border-gray-100 flex flex-col items-center py-8 gap-8 z-50">
        <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-200 mb-4">
          <ShoppingCart size={24} />
        </div>
        
        <button 
          onClick={() => setView('pos')}
          className={cn(
            "p-4 rounded-2xl transition-all duration-300 group relative",
            view === 'pos' ? "bg-indigo-50 text-indigo-600" : "text-gray-400 hover:bg-gray-50 hover:text-gray-600"
          )}
        >
          <LayoutGrid size={24} />
          <span className="absolute left-full ml-4 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">POS</span>
        </button>

        <button 
          onClick={() => setView('products')}
          className={cn(
            "p-4 rounded-2xl transition-all duration-300 group relative",
            view === 'products' ? "bg-indigo-50 text-indigo-600" : "text-gray-400 hover:bg-gray-50 hover:text-gray-600"
          )}
        >
          <Package size={24} />
          <span className="absolute left-full ml-4 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">Produk</span>
        </button>

        <button 
          onClick={() => setView('history')}
          className={cn(
            "p-4 rounded-2xl transition-all duration-300 group relative",
            view === 'history' ? "bg-indigo-50 text-indigo-600" : "text-gray-400 hover:bg-gray-50 hover:text-gray-600"
          )}
        >
          <History size={24} />
          <span className="absolute left-full ml-4 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">Riwayat</span>
        </button>

        <div className="mt-auto flex flex-col gap-4">
          <button 
            onClick={connectPrinter}
            className={cn(
              "p-4 rounded-2xl transition-all group relative",
              printer.isConnected() ? "bg-green-50 text-green-600" : "text-gray-400 hover:bg-gray-50"
            )}
          >
            <Printer size={24} />
            <span className="absolute left-full ml-4 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">Printer</span>
          </button>
          
          <button className="p-4 text-gray-400 hover:bg-gray-50 rounded-2xl transition-all group relative">
            <Settings size={24} />
            <span className="absolute left-full ml-4 px-2 py-1 bg-gray-800 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">Pengaturan</span>
          </button>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="pl-20 min-h-screen">
        <div className="max-w-[1600px] mx-auto p-8">
          <AnimatePresence mode="wait">
            {view === 'pos' && (
              <motion.div 
                key="pos"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="grid grid-cols-1 lg:grid-cols-12 gap-8"
              >
                {/* Product Selection */}
                <div className="lg:col-span-8 space-y-8 overflow-y-auto h-[calc(100vh-8rem)] pr-4 scrollbar-hide">
                  <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 sticky top-0 bg-[#F8F9FA] z-10 pb-4">
                    <div>
                      <h1 className="text-3xl font-bold tracking-tight">SmartPOS</h1>
                      <p className="text-gray-500 mt-1">Pilih produk untuk memulai transaksi</p>
                    </div>
                    <div className="relative group">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-indigo-600 transition-colors" size={20} />
                      <input 
                        type="text"
                        placeholder="Cari produk atau kategori..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-12 pr-6 py-3 bg-white border border-gray-100 rounded-2xl w-full md:w-80 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 outline-none transition-all shadow-sm"
                      />
                    </div>
                  </header>

                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
                    {filteredProducts.map(product => (
                      <motion.button
                        key={product.id}
                        whileHover={{ y: -4 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => addToCart(product)}
                        className="bg-white p-6 rounded-3xl border border-gray-50 shadow-sm hover:shadow-xl hover:shadow-indigo-500/5 transition-all text-left flex flex-col h-full group"
                      >
                        <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider mb-1">{product.category}</span>
                        <h3 className="font-bold text-gray-900 line-clamp-2 mb-4 flex-grow text-lg">{product.name}</h3>
                        <div className="flex items-center justify-between mt-auto">
                          <span className="font-bold text-xl text-indigo-600">{formatCurrency(product.price)}</span>
                          <div className="w-10 h-10 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-400 group-hover:bg-indigo-600 group-hover:text-white transition-all shadow-sm">
                            <Plus size={20} />
                          </div>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>

                {/* Cart / Checkout Sidebar */}
                <div className="lg:col-span-4 h-[calc(100vh-8rem)]">
                  <div className="bg-white rounded-[2.5rem] shadow-xl shadow-gray-200/50 border border-gray-50 flex flex-col h-full overflow-hidden">
                    <div className="p-8 border-b border-gray-50 flex items-center justify-between">
                      <h2 className="text-xl font-bold flex items-center gap-3">
                        Keranjang
                        <span className="bg-indigo-100 text-indigo-600 text-xs px-2 py-1 rounded-lg">{cart.length}</span>
                      </h2>
                      <button 
                        onClick={() => setCart([])}
                        className="text-gray-400 hover:text-red-500 transition-colors"
                      >
                        <Trash2 size={20} />
                      </button>
                    </div>

                    <div className="flex-grow overflow-y-auto p-6 space-y-4">
                      {cart.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-gray-300 gap-4">
                          <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center">
                            <ShoppingCart size={40} />
                          </div>
                          <p className="font-medium">Keranjang masih kosong</p>
                        </div>
                      ) : (
                        cart.map(item => (
                          <div key={item.id} className="flex items-center gap-4 p-2 group">
                            <div className="w-16 h-16 bg-gray-50 rounded-2xl flex items-center justify-center text-gray-300">
                              <Package size={24} />
                            </div>
                            <div className="flex-grow min-w-0">
                              <h4 className="font-bold text-sm truncate">{item.name}</h4>
                              <p className="text-gray-500 text-sm">{formatCurrency(item.price)}</p>
                            </div>
                            <div className="flex items-center bg-gray-50 rounded-xl p-1">
                              <button 
                                onClick={() => updateQuantity(item.id!, -1)}
                                className="w-8 h-8 flex items-center justify-center hover:bg-white hover:shadow-sm rounded-lg transition-all"
                              >
                                <Minus size={14} />
                              </button>
                              <span className="w-8 text-center font-bold text-sm">{item.quantity}</span>
                              <button 
                                onClick={() => updateQuantity(item.id!, 1)}
                                className="w-8 h-8 flex items-center justify-center hover:bg-white hover:shadow-sm rounded-lg transition-all"
                              >
                                <Plus size={14} />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="p-8 bg-gray-50/50 space-y-6">
                      <div className="space-y-2">
                        <div className="flex justify-between text-gray-500 text-sm">
                          <span>Subtotal</span>
                          <span>{formatCurrency(cartTotal)}</span>
                        </div>
                        <div className="flex justify-between text-gray-500 text-sm">
                          <span>Pajak (0%)</span>
                          <span>Rp. 0</span>
                        </div>
                        <div className="flex justify-between items-end pt-2">
                          <span className="font-bold text-gray-900">Total</span>
                          <span className="text-2xl font-bold text-indigo-600">{formatCurrency(cartTotal)}</span>
                        </div>
                      </div>

                      <button
                        disabled={cart.length === 0}
                        onClick={() => setIsCheckoutOpen(true)}
                        className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 disabled:bg-gray-200 disabled:shadow-none transition-all flex items-center justify-center gap-2 group"
                      >
                        Lanjut ke Pembayaran
                        <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {view === 'products' && (
              <motion.div 
                key="products"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <header className="flex items-center justify-between">
                  <div>
                    <h1 className="text-3xl font-bold tracking-tight">Manajemen Produk</h1>
                    <p className="text-gray-500 mt-1">Kelola stok dan daftar menu Anda</p>
                  </div>
                  <button 
                    onClick={() => {
                      setEditingProduct({ name: '', price: 0, stock: 0, category: '' });
                      setIsProductModalOpen(true);
                    }}
                    className="bg-indigo-600 text-white px-6 py-3 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all flex items-center gap-2"
                  >
                    <Plus size={20} />
                    Tambah Produk
                  </button>
                </header>

                <div className="bg-white rounded-[2rem] border border-gray-100 overflow-hidden shadow-sm">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-gray-50/50 border-b border-gray-100">
                        <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider">Produk</th>
                        <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider">Kategori</th>
                        <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider">Harga</th>
                        <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider">Stok</th>
                        <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {products.map(product => (
                        <tr key={product.id} className="hover:bg-gray-50/50 transition-colors group">
                          <td className="px-8 py-5">
                            <div className="flex items-center gap-4">
                              <div className="w-12 h-12 bg-gray-50 rounded-xl flex items-center justify-center text-gray-300 group-hover:bg-white transition-colors">
                                <Package size={20} />
                              </div>
                              <span className="font-bold text-gray-900">{product.name}</span>
                            </div>
                          </td>
                          <td className="px-8 py-5">
                            <span className="px-3 py-1 bg-gray-100 text-gray-600 text-xs rounded-lg font-bold uppercase tracking-wider">
                              {product.category}
                            </span>
                          </td>
                          <td className="px-8 py-5 font-bold">{formatCurrency(product.price)}</td>
                          <td className="px-8 py-5">
                            <span className={cn(
                              "font-bold",
                              product.stock < 10 ? "text-red-500" : "text-gray-600"
                            )}>
                              {product.stock}
                            </span>
                          </td>
                          <td className="px-8 py-5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button 
                                onClick={() => {
                                  setEditingProduct(product);
                                  setIsProductModalOpen(true);
                                }}
                                className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-all"
                              >
                                <Settings size={18} />
                              </button>
                              <button 
                                onClick={() => handleDeleteProduct(product.id!)}
                                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                              >
                                <Trash2 size={18} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            )}

            {view === 'history' && (
              <motion.div 
                key="history"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                <header>
                  <h1 className="text-3xl font-bold tracking-tight">Riwayat Transaksi</h1>
                  <p className="text-gray-500 mt-1">Pantau semua aktivitas penjualan Anda</p>
                </header>
                <div className="bg-white rounded-[2rem] border border-gray-100 overflow-hidden shadow-sm">
                  <TransactionHistory />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Checkout Modal */}
      <AnimatePresence>
        {isCheckoutOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCheckoutOpen(false)}
              className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white w-full max-w-2xl rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-gray-50 flex items-center justify-between">
                <h2 className="text-2xl font-bold">Pembayaran</h2>
                <button onClick={() => setIsCheckoutOpen(false)} className="p-2 hover:bg-gray-50 rounded-xl transition-colors">
                  <X size={24} />
                </button>
              </div>

              <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="space-y-6">
                  <div>
                    <label className="block text-sm font-bold text-gray-400 uppercase tracking-widest mb-4">Metode Pembayaran</label>
                    <div className="grid grid-cols-1 gap-3">
                      <button 
                        onClick={() => setPaymentMethod('cash')}
                        className={cn(
                          "flex items-center gap-4 p-4 rounded-2xl border-2 transition-all",
                          paymentMethod === 'cash' ? "border-indigo-600 bg-indigo-50" : "border-gray-100 hover:border-gray-200"
                        )}
                      >
                        <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", paymentMethod === 'cash' ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-400")}>
                          <Banknote size={24} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold">Tunai</p>
                          <p className="text-xs text-gray-500">Bayar dengan uang fisik</p>
                        </div>
                      </button>

                      <button 
                        onClick={() => setPaymentMethod('qris')}
                        className={cn(
                          "flex items-center gap-4 p-4 rounded-2xl border-2 transition-all",
                          paymentMethod === 'qris' ? "border-indigo-600 bg-indigo-50" : "border-gray-100 hover:border-gray-200"
                        )}
                      >
                        <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", paymentMethod === 'qris' ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-400")}>
                          <CreditCard size={24} />
                        </div>
                        <div className="text-left">
                          <p className="font-bold">QRIS</p>
                          <p className="text-xs text-gray-500">Scan barcode otomatis</p>
                        </div>
                      </button>
                    </div>
                  </div>

                  {paymentMethod === 'cash' && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                      <label className="block text-sm font-bold text-gray-400 uppercase tracking-widest mb-2">Uang Diterima</label>
                      <input 
                        type="number"
                        placeholder="0"
                        value={cashReceived}
                        onChange={(e) => setCashReceived(e.target.value)}
                        className="w-full px-6 py-4 bg-gray-50 border-none rounded-2xl text-2xl font-bold focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </motion.div>
                  )}
                </div>

                <div className="bg-gray-50 rounded-3xl p-8 flex flex-col">
                  <div className="flex-grow space-y-4">
                    <div className="flex justify-between text-gray-500">
                      <span>Total Tagihan</span>
                      <span className="font-bold text-gray-900">{formatCurrency(cartTotal)}</span>
                    </div>
                    {paymentMethod === 'cash' && cashReceived && (
                      <div className="flex justify-between text-indigo-600 font-bold text-lg pt-4 border-t border-gray-200">
                        <span>Kembalian</span>
                        <span>{formatCurrency(Math.max(0, Number(cashReceived) - cartTotal))}</span>
                      </div>
                    )}
                    {paymentMethod === 'qris' && (
                      <div className="flex flex-col items-center justify-center py-4 gap-4">
                        <div className="bg-white p-4 rounded-2xl shadow-sm">
                          <QRCodeSVG value={`SMARTPOS-${cartTotal}`} size={160} />
                        </div>
                        <p className="text-xs text-gray-400 text-center">Scan QRIS untuk menyelesaikan pembayaran</p>
                      </div>
                    )}
                  </div>

                  <button 
                    disabled={!paymentMethod || (paymentMethod === 'cash' && Number(cashReceived) < cartTotal)}
                    onClick={handleCheckout}
                    className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 disabled:bg-gray-200 disabled:shadow-none transition-all mt-8"
                  >
                    Selesaikan Transaksi
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Product Modal */}
      <AnimatePresence>
        {isProductModalOpen && editingProduct && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsProductModalOpen(false)}
              className="absolute inset-0 bg-gray-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white w-full max-w-md rounded-[2.5rem] shadow-2xl overflow-hidden"
            >
              <div className="p-8 border-b border-gray-50 flex items-center justify-between">
                <h2 className="text-2xl font-bold">{editingProduct.id ? 'Edit Produk' : 'Tambah Produk'}</h2>
                <button onClick={() => setIsProductModalOpen(false)} className="p-2 hover:bg-gray-50 rounded-xl transition-colors">
                  <X size={24} />
                </button>
              </div>

              <form onSubmit={handleSaveProduct} className="p-8 space-y-6">
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-gray-400 uppercase mb-2">Nama Produk</label>
                    <input 
                      required
                      type="text"
                      value={editingProduct.name || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, name: e.target.value })}
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-bold text-gray-400 uppercase mb-2">Harga</label>
                      <input 
                        required
                        type="number"
                        value={editingProduct.price || ''}
                        onChange={(e) => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })}
                        className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-gray-400 uppercase mb-2">Stok</label>
                      <input 
                        required
                        type="number"
                        value={editingProduct.stock || 0}
                        onChange={(e) => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })}
                        className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-gray-400 uppercase mb-2">Kategori</label>
                    <input 
                      type="text"
                      value={editingProduct.category || ''}
                      onChange={(e) => setEditingProduct({ ...editingProduct, category: e.target.value })}
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                </div>

                <button 
                  type="submit"
                  className="w-full bg-indigo-600 text-white py-4 rounded-2xl font-bold shadow-lg shadow-indigo-200 hover:bg-indigo-700 transition-all"
                >
                  Simpan Produk
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TransactionHistory() {
  const transactions = useLiveQuery(() => db.transactions.orderBy('created_at').reverse().limit(50).toArray()) || [];

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="bg-gray-50 border-b border-gray-200">
            <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider">ID</th>
            <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider">Waktu</th>
            <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider">Metode</th>
            <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider">Total</th>
            <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-wider text-right">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-50">
          {transactions.map(tx => (
            <tr key={tx.id} className="hover:bg-gray-50/50 transition-colors">
              <td className="px-8 py-5 font-mono text-sm text-gray-500">#{tx.id}</td>
              <td className="px-8 py-5 text-sm text-gray-600">
                {new Date(tx.created_at).toLocaleString('id-ID')}
              </td>
              <td className="px-8 py-5">
                <span className={cn(
                  "px-3 py-1 text-[10px] rounded-lg font-bold uppercase tracking-widest",
                  tx.payment_method === 'cash' ? "bg-emerald-50 text-emerald-600" : "bg-blue-50 text-blue-600"
                )}>
                  {tx.payment_method}
                </span>
              </td>
              <td className="px-8 py-5 font-bold text-gray-900">{formatCurrency(tx.total)}</td>
              <td className="px-8 py-5 text-right">
                <span className="text-emerald-500 flex items-center justify-end gap-1 font-bold text-xs">
                  <Check size={14} />
                  SUKSES
                </span>
              </td>
            </tr>
          ))}
          {transactions.length === 0 && (
            <tr>
              <td colSpan={5} className="px-8 py-20 text-center text-gray-400">
                Belum ada transaksi
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
