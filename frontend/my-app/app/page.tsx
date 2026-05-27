'use client';
import React, { useState, useEffect, useMemo } from 'react';
import io from 'socket.io-client';
import axios from 'axios';
import { 
  ShoppingCart, User as UserIcon, LogOut, Settings, Trash2, Edit, X, 
  Plus, Minus, Package, Clock, ShieldCheck, Smartphone, Mail, Info,
  HardDrive, Users, ShoppingBag, XCircle, ImageIcon, Cpu, CheckCircle,
  Truck, XSquare, ChevronRight
} from 'lucide-react';

// ==========================================
// 1. GLOBAL CONFIGURATION & TYPES
// ==========================================

const API_URL = process.env.NEXT_PUBLIC_API_URL || '';
let socket: any;

interface Product {
  id: string; 
  brand: string;
  modelName: string;
  price: number;
  basePrice: number;
  bfPrice?: number;
  isBlackFridayApplied: boolean;
  stockQuantity: number;
  images?: string[];
  specs: {
    processor: string;
    graphics: string;
    ram: string;
    storage: string;
    display: string;
    os: string;
  };
}

interface CartItem {
  laptopId: string;
  brand: string;
  model: string;
  price: number;
  quantity: number;
  image?: string;
}

interface User {
  fullName: string;
  role: string;
}

export default function PremiumLaptopStore() {
  // --- APPLICATION STATE ---
  const [view, setView] = useState('home'); 
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  
  // --- DATA STATE ---
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [transportFee, setTransportFee] = useState(250);
  
  // --- BLACK FRIDAY REAL-TIME STATE ---
  const [bfState, setBfState] = useState({ active: false, msRemaining: 0 });
  
  // --- UI CONTROLS ---
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [notification, setNotification] = useState<{msg: string, type: string} | null>(null);

  // --- COMPONENT LOCAL STATES ---
  const [isLogin, setIsLogin] = useState(true);
  const [phone, setPhone] = useState('');
  const [pass, setPass] = useState('');
  const [name, setName] = useState('');
  const [bfHours, setBfHours] = useState(24);
  const [newFee, setNewFee] = useState(250);

  // --- ADMIN STATE ---
  const [adminTab, setAdminTab] = useState('dashboard');
  const [adminUsers, setAdminUsers] = useState<any[]>([]);
  const [adminOrders, setAdminOrders] = useState<any[]>([]);
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState({
    brand: '', modelName: '', basePrice: 0, bfPrice: '', stockQuantity: 0, images: '',
    processor: '', graphics: '', ram: '', storage: '', display: '', os: ''
  });

  // ==========================================
  // 2. INITIALIZATION & WEB-SOCKETS
  // ==========================================
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      setToken(savedToken);
      setUser(JSON.parse(savedUser));
    }

    socket = io(API_URL, {
      transports: ["websocket"], 
      path: "/socket.io",        
      withCredentials: false     
    });
    
    socket.on('blackFridayTick', (data: { msRemaining: number }) => {
      setBfState({ active: true, msRemaining: data.msRemaining });
      fetchProducts(); 
    });
    
    socket.on('blackFridayEnded', () => {
      setBfState({ active: false, msRemaining: 0 });
      fetchProducts();
      showToast('Black Friday has ended!', 'info');
    });

    socket.on('stockUpdated', (data: { laptopId: string, newStockQuantity: number }) => {
      setProducts(prev => prev.map(p => p.id === data.laptopId ? { ...p, stockQuantity: data.newStockQuantity } : p));
    });

    fetchProducts();
    return () => {
      if (socket) socket.disconnect();
    };
  }, []);

  useEffect(() => {
    if (user?.role === 'admin' && token && socket) {
      socket.emit('joinAdminChannel', token);
    }
  }, [user, token]);

  useEffect(() => {
    if (view === 'admin' && token) {
      fetchAdminData();
    }
  }, [adminTab, view, token]);

  const fetchProducts = async () => {
    try {
      const res = await axios.get(`${API_URL}/api/products/catalog`);
      setProducts(res.data); 
    } catch (err) { 
      console.error("Failed to fetch catalog", err); 
    }
  };

  const showToast = (msg: string, type: string = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3000);
  };

  // ==========================================
  // 3. CART & CHECKOUT LOGIC
  // ==========================================
  const addToCart = (product: Product, qty: number = 1) => {
    if (product.stockQuantity < qty) return showToast('Not enough stock!', 'error');
    setCart(prev => {
      const existing = prev.find(item => item.laptopId === product.id);
      if (existing) {
        return prev.map(item => item.laptopId === product.id ? { ...item, quantity: item.quantity + qty } : item);
      }
      return [...prev, { laptopId: product.id, brand: product.brand, model: product.modelName, price: product.price, quantity: qty, image: product.images?.[0] }];
    });
    showToast(`${product.modelName} added to cart`);
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.laptopId === id) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

  const removeFromCart = (id: string) => setCart(prev => prev.filter(item => item.laptopId !== id));

  const cartSubtotal = useMemo(() => cart.reduce((acc, item) => acc + (item.price * item.quantity), 0), [cart]);
  const cartGrandTotal = cartSubtotal > 0 ? cartSubtotal + transportFee : 0;

  const handleCheckout = async (method: string) => {
    if (!token) return setView('auth');
    try {
      await axios.post(`${API_URL}/api/orders/create`, 
        { cartItems: cart, paymentMethod: method },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      showToast('Order placed successfully!');
      setCart([]);
      setView('home');
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Checkout failed', 'error');
    }
  };

  // ==========================================
  // 4. ADMIN ACTIONS
  // ==========================================
  const fetchAdminData = async () => {
    if (adminTab === 'users') {
      try {
        const res = await axios.get(`${API_URL}/api/admin/users`, { headers: { Authorization: `Bearer ${token}` } });
        setAdminUsers(res.data);
      } catch (err) { showToast('Failed to fetch users', 'error'); }
    }
    if (adminTab === 'orders') {
      try {
        const res = await axios.get(`${API_URL}/api/admin/orders`, { headers: { Authorization: `Bearer ${token}` } });
        setAdminOrders(res.data);
      } catch (err) { console.warn('Order fetch requires backend route setup'); }
    }
  };

  const toggleBF = async (active: boolean) => {
    try {
      await axios.post(`${API_URL}/api/admin/config/black-friday`, { active, durationHours: bfHours }, { headers: { Authorization: `Bearer ${token}` } });
      showToast(`Black Friday ${active ? 'Activated' : 'Deactivated'}. Prices restored to normal.`);
      fetchProducts(); 
    } catch (err) { showToast('BF Toggle Failed', 'error'); }
  };

  const updateFee = async () => {
    try {
      await axios.post(`${API_URL}/api/admin/config/transport`, { amount: newFee }, { headers: { Authorization: `Bearer ${token}` } });
      setTransportFee(newFee);
      showToast('Transport fee updated globally');
    } catch (err) { showToast('Fee Update Failed', 'error'); }
  };

  const openProductModal = (product: Product | null = null) => {
    if (product) {
      setEditingProductId(product.id);
      setProductForm({
        brand: product.brand, modelName: product.modelName, basePrice: product.basePrice, 
        bfPrice: product.bfPrice?.toString() || '', stockQuantity: product.stockQuantity, 
        images: product.images?.join(', ') || '',
        processor: product.specs?.processor || '', graphics: product.specs?.graphics || '', 
        ram: product.specs?.ram || '', storage: product.specs?.storage || '', 
        display: product.specs?.display || '', os: product.specs?.os || ''
      });
    } else {
      setEditingProductId(null);
      setProductForm({ brand: '', modelName: '', basePrice: 0, bfPrice: '', stockQuantity: 0, images: '', processor: '', graphics: '', ram: '', storage: '', display: '', os: '' });
    }
    setIsProductModalOpen(true);
  };

  const saveProduct = async () => {
    try {
      const payload = {
        brand: productForm.brand, modelName: productForm.modelName, 
        basePrice: Number(productForm.basePrice), bfPrice: productForm.bfPrice ? Number(productForm.bfPrice) : null,
        stockQuantity: Number(productForm.stockQuantity),
        images: productForm.images.split(',').map(url => url.trim()).filter(url => url !== ''),
        specs: { processor: productForm.processor, graphics: productForm.graphics, ram: productForm.ram, storage: productForm.storage, display: productForm.display, os: productForm.os }
      };

      if (editingProductId) {
        await axios.put(`${API_URL}/api/admin/laptops/${editingProductId}/edit`, payload, { headers: { Authorization: `Bearer ${token}` } });
        showToast('Product updated successfully');
      } else {
        await axios.post(`${API_URL}/api/admin/laptops/add`, payload, { headers: { Authorization: `Bearer ${token}` } });
        showToast('Product added successfully');
      }
      setIsProductModalOpen(false);
      fetchProducts();
    } catch (err) { showToast('Failed to save product', 'error'); }
  };

  const deleteProduct = async (id: string) => {
    if (!window.confirm('Are you sure you want to delete this product?')) return;
    try {
      await axios.delete(`${API_URL}/api/admin/laptops/${id}/destroy`, { headers: { Authorization: `Bearer ${token}` } });
      showToast('Product deleted');
      fetchProducts();
    } catch (err) { showToast('Failed to delete product', 'error'); }
  };

  const updateUserRole = async (userId: string, currentRole: string) => {
    const newRole = currentRole === 'admin' ? 'user' : 'admin';
    try {
      await axios.put(`${API_URL}/api/admin/users/${userId}/modify`, { role: newRole }, { headers: { Authorization: `Bearer ${token}` } });
      showToast(`User role updated to ${newRole.toUpperCase()}`);
      fetchAdminData();
    } catch (err) { showToast('Failed to update user', 'error'); }
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    try {
      await axios.put(`${API_URL}/api/admin/orders/${orderId}/status`, { status }, { headers: { Authorization: `Bearer ${token}` } });
      showToast(`Order marked as ${status}`);
      fetchAdminData();
    } catch (err) { showToast('Failed to update order', 'error'); }
  };

  // ==========================================
  // 5. SUB-COMPONENTS (RENDER BLOCKS)
  // ==========================================
  
  const renderNavbar = () => (
    <nav className="sticky top-0 z-50 bg-[#0a0a0a]/95 backdrop-blur border-b border-gray-800 text-white p-4 shadow-2xl">
      <div className="max-w-7xl mx-auto flex justify-between items-center">
        <div className="text-2xl font-black tracking-tighter cursor-pointer flex items-center gap-2" onClick={() => setView('home')}>
          <div className="w-8 h-8 bg-gradient-to-br from-cyan-400 to-blue-600 rounded-lg shadow-lg shadow-cyan-500/30 flex items-center justify-center">
            <span className="text-white text-sm font-bold">LX</span>
          </div>
          LUMI<span className="text-cyan-400">X</span>
        </div>
        
        <div className="flex items-center gap-6 font-medium text-sm">
          <button onClick={() => setView('home')} className="hover:text-cyan-400 transition-colors hidden sm:block">Store</button>
          {user?.role === 'admin' && (
            <button onClick={() => setView('admin')} className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1">
              <ShieldCheck size={16}/> Admin
            </button>
          )}
          <button onClick={() => setView('cart')} className="relative p-2 hover:bg-gray-800 rounded-full transition-all">
            <ShoppingCart size={20} />
            {cart.length > 0 && <span className="absolute -top-1 -right-1 bg-cyan-500 text-black text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full animate-bounce">{cart.length}</span>}
          </button>
          {user ? (
            <div className="flex items-center gap-3 bg-[#111111] border border-gray-800 px-4 py-1.5 rounded-full">
              <span className="text-gray-300 truncate max-w-[100px] hidden sm:block">{user.fullName}</span>
              <button onClick={() => { localStorage.clear(); setUser(null); setToken(null); setView('home'); }} className="text-red-400 hover:text-red-300"><LogOut size={16}/></button>
            </div>
          ) : (
            <button onClick={() => setView('auth')} className="bg-white hover:bg-gray-200 text-black px-5 py-2 rounded-full font-bold shadow-lg transition-all hover:scale-105">Login</button>
          )}
        </div>
      </div>
    </nav>
  );

  const renderBfBanner = () => {
    if (!bfState.active) return null;
    const hours = Math.floor((bfState.msRemaining / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((bfState.msRemaining / 1000 / 60) % 60);
    const secs = Math.floor((bfState.msRemaining / 1000) % 60);
    
    return (
      <div className="bg-gradient-to-r from-red-600 via-pink-600 to-purple-600 text-white py-3 px-4 text-center shadow-lg animate-pulse-slow">
        <h3 className="font-black text-sm sm:text-xl uppercase tracking-widest flex items-center justify-center gap-3">
          🔥 BLACK FRIDAY IS LIVE 🔥 
          <span className="bg-black/40 px-3 py-1 rounded font-mono border border-white/20">
            {String(hours).padStart(2,'0')}:{String(mins).padStart(2,'0')}:{String(secs).padStart(2,'0')}
          </span>
        </h3>
      </div>
    );
  };

  const renderHome = () => (
    <div className="w-full max-w-7xl mx-auto p-4 md:p-6 animate-fade-in bg-[#0a0a0a]">
      <div className="mb-12 text-center space-y-4 pt-10 px-2">
        <h1 className="text-4xl md:text-7xl font-black text-white tracking-tight">
          Next-Gen <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-600">Computing.</span>
        </h1>
        <p className="text-gray-400 text-sm md:text-lg max-w-2xl mx-auto">
          Discover the ultimate UI/UX experience. Elite machines, transparent pricing, and instant checkout.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-8">
        {products.map(p => (
          <div key={p.id} className="group bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden hover:border-cyan-500/50 transition-all duration-500 hover:shadow-2xl hover:shadow-cyan-500/10 flex flex-col w-full">
            <div className="relative h-48 bg-[#1a1a1a] flex items-center justify-center overflow-hidden cursor-pointer" onClick={() => setSelectedProduct(p)}>
              {p.isBlackFridayApplied && (
                <div className="absolute top-3 left-3 bg-red-500 text-white text-xs font-black px-2 py-1 rounded uppercase tracking-wider z-10 shadow-lg">
                  Sale
                </div>
              )}
              {p.images && p.images.length > 0 ? (
                <img 
                  src={p.images[0]} 
                  alt={p.modelName} 
                  className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" 
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none';
                    (e.target as HTMLImageElement).nextElementSibling?.classList.remove('hidden');
                  }}
                />
              ) : null}
              <div className={`w-full h-full bg-gradient-to-br from-gray-800 to-gray-900 flex items-center justify-center group-hover:scale-110 transition-transform duration-700 ${p.images && p.images.length > 0 ? 'hidden' : ''}`}>
                <Smartphone size={48} className="text-gray-600" />
              </div>
            </div>
            
            <div className="p-4 md:p-5 flex-1 flex flex-col">
              <div className="text-[10px] md:text-xs text-cyan-400 font-bold uppercase tracking-wider mb-1">{p.brand}</div>
              <h3 className="text-white font-bold text-base md:text-lg leading-tight mb-2 flex-1 cursor-pointer hover:text-cyan-400 truncate" onClick={() => setSelectedProduct(p)}>
                {p.modelName}
              </h3>
              
              <div className="flex items-end justify-between mt-4">
                <div>
                  {p.isBlackFridayApplied ? (
                    <div className="flex flex-col">
                      <span className="text-gray-500 line-through text-[10px] md:text-sm">KES {p.basePrice.toLocaleString()}</span>
                      <span className="text-red-400 font-black text-lg md:text-2xl">KES {p.price.toLocaleString()}</span>
                    </div>
                  ) : (
                    <span className="text-white font-black text-lg md:text-xl">KES {p.price.toLocaleString()}</span>
                  )}
                </div>
                <button 
                  onClick={() => addToCart(p)} 
                  disabled={p.stockQuantity === 0} 
                  className="bg-white hover:bg-gray-200 text-black w-10 h-10 rounded-full flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed transition-transform active:scale-95 shrink-0"
                >
                  <Plus size={20} />
                </button>
              </div>
              <div className="mt-3 text-[10px] md:text-xs text-gray-500 flex justify-between">
                <span className="truncate mr-2">{p.specs?.ram} • {p.specs?.storage}</span>
                <span className={p.stockQuantity > 0 ? "text-green-400" : "text-red-500"}>
                  {p.stockQuantity > 0 ? `${p.stockQuantity} in stock` : 'Out of Stock'}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderProductModal = () => {
    if (!selectedProduct) return null;
    const p = selectedProduct;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
        <div className="bg-[#111111] border border-gray-800 rounded-3xl w-full max-w-4xl max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col md:flex-row relative">
          <button onClick={() => setSelectedProduct(null)} className="absolute top-4 right-4 text-gray-400 hover:text-white bg-gray-800 rounded-full p-2 z-10"><X size={20}/></button>
          
          <div className="md:w-1/2 bg-[#1a1a1a] p-8 flex items-center justify-center min-h-[300px] overflow-hidden">
             {p.images && p.images.length > 0 ? (
               <img src={p.images[0]} alt={p.modelName} className="max-h-full max-w-full object-contain drop-shadow-2xl" />
             ) : (
               <div className="w-64 h-64 bg-gray-800 rounded-full shadow-inner flex items-center justify-center border-8 border-[#111111]">
                 <Package size={64} className="text-gray-500"/>
               </div>
             )}
          </div>
          
          <div className="md:w-1/2 p-6 md:p-8 flex flex-col">
            <span className="text-cyan-400 font-black tracking-widest text-sm uppercase">{p.brand}</span>
            <h2 className="text-2xl md:text-3xl font-bold text-white mt-1 mb-6">{p.modelName}</h2>
            
            <div className="space-y-4 flex-1">
              <h4 className="text-white font-semibold border-b border-gray-800 pb-2">Technical Specifications</h4>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><span className="text-gray-500 block text-xs uppercase">Processor</span><span className="text-gray-200">{p.specs?.processor}</span></div>
                <div><span className="text-gray-500 block text-xs uppercase">Graphics</span><span className="text-gray-200">{p.specs?.graphics}</span></div>
                <div><span className="text-gray-500 block text-xs uppercase">Memory</span><span className="text-gray-200">{p.specs?.ram}</span></div>
                <div><span className="text-gray-500 block text-xs uppercase">Storage</span><span className="text-gray-200">{p.specs?.storage}</span></div>
                <div><span className="text-gray-500 block text-xs uppercase">Display</span><span className="text-gray-200">{p.specs?.display}</span></div>
                <div><span className="text-gray-500 block text-xs uppercase">OS</span><span className="text-gray-200">{p.specs?.os}</span></div>
              </div>
            </div>

            <div className="mt-8 bg-[#1a1a1a] border border-gray-800 p-4 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="w-full sm:w-auto text-center sm:text-left">
                <p className="text-gray-400 text-sm">Total Price</p>
                <p className="text-2xl font-black text-white">KES {p.price.toLocaleString()}</p>
              </div>
              <button onClick={() => { addToCart(p); setSelectedProduct(null); }} className="w-full sm:w-auto bg-white text-black px-6 py-3 rounded-xl font-bold hover:bg-gray-200 transition-all">
                Add to Cart
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderCart = () => (
    <div className="max-w-4xl mx-auto p-4 md:p-6 py-12 animate-fade-in text-white">
      <h2 className="text-3xl font-black mb-8 flex items-center gap-3"><ShoppingCart className="text-cyan-400"/> Your Cart</h2>
      
      {cart.length === 0 ? (
        <div className="text-center py-20 bg-[#111111] border border-gray-800 rounded-3xl">
          <Package size={64} className="mx-auto text-gray-700 mb-4"/>
          <h3 className="text-xl font-bold text-gray-400">Cart is empty</h3>
          <button onClick={() => setView('home')} className="mt-6 text-cyan-400 hover:text-cyan-300 font-semibold">Browse Store &rarr;</button>
        </div>
      ) : (
        <div className="flex flex-col lg:flex-row gap-8">
          <div className="flex-1 space-y-4">
            {cart.map(item => (
              <div key={item.laptopId} className="bg-[#111111] p-4 rounded-2xl flex flex-col sm:flex-row items-center gap-4 border border-gray-800 text-center sm:text-left">
                <div className="w-20 h-20 bg-[#1a1a1a] rounded-xl flex items-center justify-center overflow-hidden">
                  {item.image ? <img src={item.image} alt={item.model} className="object-cover w-full h-full"/> : <Package className="text-gray-600"/>}
                </div>
                <div className="flex-1 w-full">
                  <h4 className="font-bold text-lg leading-tight truncate">{item.model}</h4>
                  <p className="text-cyan-400 font-semibold text-sm">KES {item.price.toLocaleString()}</p>
                </div>
                <div className="flex items-center gap-3 bg-[#1a1a1a] rounded-lg p-1">
                  <button onClick={() => updateCartQty(item.laptopId, -1)} className="p-2 hover:text-cyan-400"><Minus size={16}/></button>
                  <span className="font-mono w-6 text-center">{item.quantity}</span>
                  <button onClick={() => updateCartQty(item.laptopId, 1)} className="p-2 hover:text-cyan-400"><Plus size={16}/></button>
                </div>
                <button onClick={() => removeFromCart(item.laptopId)} className="p-3 text-gray-500 hover:text-red-400"><Trash2 size={20}/></button>
              </div>
            ))}
          </div>
          
          <div className="w-full lg:w-80 bg-[#111111] p-6 rounded-3xl border border-gray-800 h-fit sticky top-24">
            <h3 className="font-bold text-xl mb-6">Summary</h3>
            <div className="space-y-3 text-sm text-gray-400 border-b border-gray-800 pb-4 mb-4">
              <div className="flex justify-between"><span>Subtotal</span><span className="text-white">KES {cartSubtotal.toLocaleString()}</span></div>
              <div className="flex justify-between"><span>Transport Fee</span><span className="text-white">KES {transportFee.toLocaleString()}</span></div>
            </div>
            <div className="flex justify-between items-end mb-8">
              <span className="text-gray-400">Total</span>
              <span className="text-2xl font-black text-white">KES {cartGrandTotal.toLocaleString()}</span>
            </div>
            
            <button onClick={() => handleCheckout('mpesa')} className="w-full bg-[#4CAF50] hover:bg-[#45a049] text-white py-3 rounded-xl font-bold mb-3 shadow-lg shadow-green-900/50 transition-all flex justify-center items-center gap-2">
              <Smartphone size={18}/> Pay via M-Pesa
            </button>
            <p className="text-xs text-center text-gray-500">Secure encrypted checkout.</p>
          </div>
        </div>
      )}
    </div>
  );

  const renderAuth = () => {
    const handleAuth = async (e: React.FormEvent) => {
      e.preventDefault();
      try {
        const url = isLogin ? '/api/auth/login' : '/api/auth/signup';
        const payload = isLogin ? { phoneNumber: phone, password: pass } : { phoneNumber: phone, password: pass, fullName: name };
        const res = await axios.post(API_URL + url, payload);
        localStorage.setItem('token', res.data.token);
        localStorage.setItem('user', JSON.stringify(res.data.user));
        setToken(res.data.token);
        setUser(res.data.user);
        showToast('Authentication Successful', 'success');
        setView('home');
      } catch (err: any) { 
        showToast(err.response?.data?.error || 'Auth Error', 'error'); 
      }
    };
  
    return (
      <div className="min-h-[80vh] flex items-center justify-center p-4 bg-[#0a0a0a]">
        <div className="bg-[#111111] p-10 rounded-2xl w-full max-w-md border border-gray-800 shadow-2xl relative">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 to-cyan-400 rounded-t-2xl"></div>
          
          <div className="mb-8">
            <h2 className="text-3xl font-semibold text-white tracking-tight mb-2">
              {isLogin ? 'Welcome back' : 'Create an account'}
            </h2>
            <p className="text-gray-400 text-sm">
              {isLogin ? 'Enter your credentials to access the system.' : 'Join the hardware administration network.'}
            </p>
          </div>
          
          <form onSubmit={handleAuth} className="space-y-5">
            {!isLogin && (
              <div>
                <label className="text-xs font-medium text-gray-400 uppercase tracking-wider">Full Name</label>
                <input type="text" value={name} onChange={e=>setName(e.target.value)} required 
                  className="w-full mt-1 bg-[#1a1a1a] text-white px-4 py-3 rounded-lg border border-gray-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 outline-none transition-all"/>
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-gray-400 uppercase tracking-wider">Phone Number</label>
              <input type="tel" placeholder="e.g. 0712..." value={phone} onChange={e=>setPhone(e.target.value)} required 
                className="w-full mt-1 bg-[#1a1a1a] text-white px-4 py-3 rounded-lg border border-gray-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 outline-none transition-all"/>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-400 uppercase tracking-wider">Password</label>
              <input type="password" value={pass} onChange={e=>setPass(e.target.value)} required 
                className="w-full mt-1 bg-[#1a1a1a] text-white px-4 py-3 rounded-lg border border-gray-800 focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 outline-none transition-all"/>
            </div>
            
            <button type="submit" className="w-full bg-white text-black font-semibold py-3 rounded-lg hover:bg-gray-200 transition-colors mt-2">
              {isLogin ? 'Sign In' : 'Sign Up'}
            </button>
          </form>
  
          <div className="mt-8 text-center text-sm text-gray-500">
            {isLogin ? "Don't have an account? " : "Already registered? "}
            <button onClick={() => setIsLogin(!isLogin)} className="text-white hover:text-cyan-400 font-medium transition-colors">
              {isLogin ? 'Sign up' : 'Log in'}
            </button>
          </div>
        </div>
      </div>
    );
  };
  
  const renderAdmin = () => {
    if (user?.role !== 'admin') {
      return (
        <div className="min-h-[80vh] flex items-center justify-center bg-[#0a0a0a]">
          <div className="text-center bg-red-950/20 border border-red-900/50 p-10 rounded-2xl">
            <h2 className="text-red-500 font-bold text-2xl tracking-widest mb-2">403 FORBIDDEN</h2>
            <p className="text-gray-400">You lack the necessary clearance to view this module.</p>
          </div>
        </div>
      );
    }
    
    return (
      <div className="flex min-h-[80vh] bg-[#0a0a0a] text-white">
        {/* SIDEBAR NAVIGATION */}
        <aside className="w-64 bg-[#111111] border-r border-gray-800 flex flex-col hidden md:flex">
          <div className="p-6 border-b border-gray-800">
            <h1 className="text-xl font-bold tracking-tight flex items-center gap-2">
              <Settings className="text-cyan-400" size={24}/> Admin Panel
            </h1>
          </div>
          <nav className="flex-1 p-4 space-y-2">
            {[
              { id: 'dashboard', icon: <Settings size={20}/>, label: 'System Control' },
              { id: 'catalog', icon: <HardDrive size={20}/>, label: 'Products & Stock' },
              { id: 'users', icon: <Users size={20}/>, label: 'User Management' },
              { id: 'orders', icon: <ShoppingBag size={20}/>, label: 'Order Fulfillment' }
            ].map(tab => (
              <button 
                key={tab.id}
                onClick={() => setAdminTab(tab.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all ${
                  adminTab === tab.id 
                    ? 'bg-cyan-500/10 text-cyan-400' 
                    : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-gray-200'
                }`}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </nav>
        </aside>
  
        {/* MAIN CONTENT AREA */}
        <main className="flex-1 p-6 md:p-10 overflow-y-auto">
          
          {/* TAB 1: SYSTEM DASHBOARD */}
          {adminTab === 'dashboard' && (
            <div className="max-w-5xl animate-fade-in">
              <h2 className="text-2xl font-semibold mb-8">System Control</h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Event Override (Black Friday) */}
                <div className="bg-[#111111] border border-gray-800 rounded-2xl p-6 relative overflow-hidden">
                  <div className={`absolute top-0 left-0 w-1 h-full ${bfState.active ? 'bg-red-500' : 'bg-gray-700'}`}></div>
                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <h3 className="font-semibold text-lg text-white">Black Friday Engine</h3>
                      <p className="text-gray-400 text-sm mt-1">Override base prices with promo rates.</p>
                    </div>
                    {bfState.active ? (
                      <span className="bg-red-500/10 text-red-500 border border-red-500/20 px-3 py-1 rounded-full text-xs font-semibold animate-pulse">ACTIVE</span>
                    ) : (
                      <span className="bg-gray-800 text-gray-400 px-3 py-1 rounded-full text-xs font-semibold">STANDBY</span>
                    )}
                  </div>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="text-xs text-gray-500 uppercase font-semibold mb-2 block">Event Duration (Hours)</label>
                      <input type="number" value={bfHours} onChange={e=>setBfHours(Number(e.target.value))} disabled={bfState.active} 
                        className="w-full bg-[#1a1a1a] px-4 py-3 rounded-lg border border-gray-800 outline-none text-white focus:border-red-500 disabled:opacity-50"/>
                    </div>
                    {bfState.active ? (
                      <button onClick={() => toggleBF(false)} className="w-full bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/50 py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-all">
                        <XCircle size={18}/> Halt Protocol & Restore Prices
                      </button>
                    ) : (
                      <button onClick={() => toggleBF(true)} className="w-full bg-red-600 hover:bg-red-500 text-white py-3 rounded-lg font-semibold flex items-center justify-center gap-2 transition-all shadow-lg shadow-red-900/20">
                        <Clock size={18}/> Initiate Global Sale
                      </button>
                    )}
                  </div>
                </div>
  
                {/* Logistics */}
                <div className="bg-[#111111] border border-gray-800 rounded-2xl p-6 relative">
                  <div className="absolute top-0 left-0 w-1 h-full bg-blue-500"></div>
                  <h3 className="font-semibold text-lg text-white mb-1">Logistics Configuration</h3>
                  <p className="text-gray-400 text-sm mb-6">Manage base transport and delivery variables.</p>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="text-xs text-gray-500 uppercase font-semibold mb-2 block">Base Delivery Fee (KES)</label>
                      <input type="number" value={newFee} onChange={e=>setNewFee(Number(e.target.value))} 
                        className="w-full bg-[#1a1a1a] px-4 py-3 rounded-lg border border-gray-800 outline-none text-white focus:border-blue-500 transition-all"/>
                    </div>
                    <button onClick={updateFee} className="w-full bg-blue-600 hover:bg-blue-500 text-white py-3 rounded-lg font-semibold transition-all shadow-lg shadow-blue-900/20">
                      Update Network Fees
                    </button>
                  </div>
                </div>
  
              </div>
            </div>
          )}
  
          {/* TAB 2: CATALOG */}
          {adminTab === 'catalog' && (
            <div className="animate-fade-in">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
                <div>
                  <h2 className="text-2xl font-semibold">Hardware Catalog</h2>
                  <p className="text-gray-400 text-sm mt-1">Manage laptop specifications, pricing, and stock.</p>
                </div>
                <button onClick={() => openProductModal()} className="bg-white hover:bg-gray-200 text-black px-5 py-2.5 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-all">
                  <Plus size={18}/> Add Product
                </button>
              </div>
  
              <div className="bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-[#1a1a1a] text-gray-400 border-b border-gray-800">
                      <tr>
                        <th className="px-6 py-4 font-medium">Product</th>
                        <th className="px-6 py-4 font-medium">Pricing (Base / BF)</th>
                        <th className="px-6 py-4 font-medium">Stock Status</th>
                        <th className="px-6 py-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-800">
                      {products.map(p => (
                        <tr key={p.id} className="hover:bg-[#1a1a1a]/50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="font-semibold text-white">{p.modelName}</div>
                           <div className="text-gray-500 text-xs">{p.brand} • {p.specs?.processor}</div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="text-gray-300">KES {p.basePrice.toLocaleString()}</div>
                            {p.bfPrice && <div className="text-red-400 text-xs">Promo: KES {p.bfPrice.toLocaleString()}</div>}
                          </td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${p.stockQuantity > 5 ? 'bg-green-500/10 text-green-400 border-green-500/20' : p.stockQuantity > 0 ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'}`}>
                              {p.stockQuantity} in stock
                            </span>
                          </td>
                          <td className="px-6 py-4 flex justify-end gap-3">
                            <button onClick={() => openProductModal(p)} className="text-gray-400 hover:text-cyan-400 transition-colors"><Edit size={18}/></button>
                            <button onClick={() => deleteProduct(p.id)} className="text-gray-400 hover:text-red-400 transition-colors"><Trash2 size={18}/></button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
  
          {/* TAB 3: USERS */}
          {adminTab === 'users' && (
            <div className="animate-fade-in">
              <h2 className="text-2xl font-semibold mb-2">User Management</h2>
              <p className="text-gray-400 text-sm mb-8">View registered users and manage administrative clearances.</p>
              
              <div className="bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-[#1a1a1a] text-gray-400 border-b border-gray-800">
                    <tr>
                      <th className="px-6 py-4 font-medium">User Profile</th>
                      <th className="px-6 py-4 font-medium">Contact</th>
                      <th className="px-6 py-4 font-medium">Clearance</th>
                      <th className="px-6 py-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {adminUsers.map(u => (
                      <tr key={u.id} className="hover:bg-[#1a1a1a]/50">
                        <td className="px-6 py-4 font-medium text-white">{u.fullName}</td>
                        <td className="px-6 py-4 text-gray-400">{u.phoneNumber}</td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${u.role === 'admin' ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20' : 'bg-gray-800 text-gray-300 border-gray-700'}`}>
                            {u.role.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button onClick={() => updateUserRole(u.id, u.role)} className="text-xs font-semibold text-white bg-[#1a1a1a] hover:bg-gray-800 border border-gray-700 px-3 py-1.5 rounded-md transition-colors">
                            Toggle Role
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
  
          {/* TAB 4: ORDERS */}
          {adminTab === 'orders' && (
            <div className="animate-fade-in">
              <h2 className="text-2xl font-semibold mb-2">Order Fulfillment</h2>
              <p className="text-gray-400 text-sm mb-8">Track and update customer purchase logistics.</p>
  
              <div className="bg-[#111111] border border-gray-800 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-[#1a1a1a] text-gray-400 border-b border-gray-800">
                    <tr>
                      <th className="px-6 py-4 font-medium">Order ID</th>
                      <th className="px-6 py-4 font-medium">Revenue</th>
                      <th className="px-6 py-4 font-medium">Status</th>
                      <th className="px-6 py-4 font-medium text-right">Update Logistics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {adminOrders.length === 0 ? (
                      <tr><td colSpan={4} className="p-8 text-center text-gray-500">No orders in the system yet.</td></tr>
                    ) : (
                      adminOrders.map(o => (
                        <tr key={o.id} className="hover:bg-[#1a1a1a]/50">
                          <td className="px-6 py-4 font-mono text-gray-300">#{o.id.substring(0,8)}</td>
                          <td className="px-6 py-4 font-medium text-white">KES {o.grandTotal.toLocaleString()}</td>
                          <td className="px-6 py-4">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border
                              ${o.status === 'delivered' ? 'bg-green-500/10 text-green-400 border-green-500/20' : 
                                o.status === 'shipped' ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 
                                o.status === 'cancelled' ? 'bg-red-500/10 text-red-400 border-red-500/20' : 
                                'bg-yellow-500/10 text-yellow-400 border-yellow-500/20'}`}>
                              {o.status === 'delivered' && <CheckCircle size={12}/>}
                              {o.status === 'shipped' && <Truck size={12}/>}
                              {o.status === 'cancelled' && <XSquare size={12}/>}
                              {(o.status === 'pending' || o.status === 'processing') && <Package size={12}/>}
                              {o.status.charAt(0).toUpperCase() + o.status.slice(1)}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <select 
                              value={o.status}
                              onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                              className="bg-[#1a1a1a] border border-gray-700 text-gray-300 text-sm rounded-lg px-3 py-1.5 outline-none focus:border-cyan-500"
                            >
                              <option value="pending">Pending</option>
                              <option value="processing">Processing</option>
                              <option value="shipped">Shipped</option>
                              <option value="delivered">Delivered</option>
                              <option value="cancelled">Cancelled</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
  
        </main>
      </div>
    );
  };

  const renderFooter = () => (
    <footer className="bg-[#0a0a0a] border-t border-gray-800 mt-20 pt-12 pb-8">
      <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-4 gap-8 text-sm">
        <div className="space-y-4">
          <div className="text-xl font-black text-white">LUMI<span className="text-cyan-400">X</span></div>
          <p className="text-gray-500">Premium computing hardware delivered with unprecedented speed and security across Kenya.</p>
        </div>
        <div>
          <h4 className="text-white font-bold uppercase tracking-wider mb-4">Company</h4>
          <ul className="space-y-2 text-gray-400">
            <li><a href="#" className="hover:text-cyan-400 transition-colors">About Us</a></li>
            <li><a href="#" className="hover:text-cyan-400 transition-colors">Careers</a></li>
            <li><a href="#" className="hover:text-cyan-400 transition-colors">Terms of Service</a></li>
          </ul>
        </div>
        <div>
          <h4 className="text-white font-bold uppercase tracking-wider mb-4">Support</h4>
          <ul className="space-y-2 text-gray-400">
            <li><a href="#" className="hover:text-cyan-400 transition-colors">Track Order</a></li>
            <li><a href="#" className="hover:text-cyan-400 transition-colors">Returns</a></li>
            <li><a href="#" className="hover:text-cyan-400 transition-colors">Warranty</a></li>
          </ul>
        </div>
        <div>
          <h4 className="text-white font-bold uppercase tracking-wider mb-4">Contact</h4>
          <ul className="space-y-3 text-gray-400">
            <li className="flex items-center gap-2"><Mail size={16}/> support@lumix.co.ke</li>
            <li className="flex items-center gap-2"><Smartphone size={16}/> +254 700 000 000</li>
          </ul>
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-6 mt-12 pt-8 border-t border-gray-800 text-center text-gray-600 text-xs">
        &copy; {new Date().getFullYear()} Lumix Technologies. All rights reserved. Powered by Next.js & Socket.io.
      </div>
    </footer>
  );

  // ==========================================
  // 6. MAIN RENDER PIPELINE
  // ==========================================
  return (
    <div className="min-h-screen bg-[#0a0a0a] font-sans selection:bg-cyan-500 selection:text-black">
      {notification && (
        <div className={`fixed top-24 right-4 z-[100] px-6 py-3 rounded-xl shadow-2xl font-bold flex items-center gap-2 animate-slide-in-right ${notification.type === 'error' ? 'bg-red-500 text-white' : 'bg-green-400 text-black'}`}>
          {notification.type === 'error' ? <ShieldCheck size={20}/> : <Info size={20}/>}
          {notification.msg}
        </div>
      )}

      {renderNavbar()}
      {renderBfBanner()}
      
      <main className="min-h-[70vh]">
        {view === 'home' && renderHome()}
        {view === 'cart' && renderCart()}
        {view === 'auth' && renderAuth()}
        {view === 'admin' && renderAdmin()}
      </main>

      {renderProductModal()}
      {renderFooter()}

      <style dangerouslySetInnerHTML={{__html: `
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-in { animation: fadeIn 0.4s ease-out forwards; }
        @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        .animate-slide-in-right { animation: slideInRight 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
        .animate-pulse-slow { animation: pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite; }
      `}} />
    </div>
  );
}