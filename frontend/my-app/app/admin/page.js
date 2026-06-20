"use client";
import React, { useState } from "react";

// List of Kenya's 47 Counties for localized pricing rule setup
const KENYA_COUNTIES = [
  "Mombasa", "Kwale", "Kilifi", "Tana River", "Lamu", "Taita-Taveta", "Garissa", 
  "Wajir", "Mandera", "Marsabit", "Isiolo", "Meru", "Tharaka-Nithi", "Embu", 
  "Kitui", "Machakos", "Makueni", "Nyandarua", "Nyeri", "Kirinyaga", "Murang'a", 
  "Kiambu", "Turkana", "West Pokot", "Samburu", "Trans-Nzoia", "Uasin Gishu", 
  "Elgeyo-Marakwet", "Nandi", "Baringo", "Laikipia", "Nakuru", "Narok", 
  "Kajiado", "Kericho", "Bomet", "Kakamega", "Vihiga", "Bungoma", "Busia", 
  "Siaya", "Kisumu", "Homa Bay", "Migori", "Kisii", "Nyamira", "Nairobi"
];

export default function AdminDashboard() {
  const [activeTab, setActiveTab] = useState("products");

  // --- State for Products & Specifications ---
  const [products, setProducts] = useState([
    { id: 1, name: "Core i7 Laptop", basePrice: 45000, specs: "16GB RAM, 512GB SSD", countyPrices: {} }
  ]);
  const [newProduct, setNewProduct] = useState({
    name: "",
    basePrice: "",
    specs: "",
    uploadType: "offline", // "offline" (file) or "online" (URL link)
    imageFile: null,
    imageUrl: "",
    countyPrices: {} // Dynamic pricing per county mapping { "Nairobi": 44000, "Mombasa": 46000 }
  });

  // --- State for Black Friday Countdown Timer ---
  const [blackFriday, setBlackFriday] = useState({
    isEnabled: false,
    startDate: "",
    endDate: "",
    discountPercentage: 0
  });

  // --- Mock State for User Management & Logs ---
  const [users, setUsers] = useState([
    { id: 1, name: "Michael Dev", email: "michael@dev.com", role: "Developer", status: "Active" },
    { id: 2, name: "John Doe", email: "john@test.com", role: "User", status: "Suspended" }
  ]);

  const [logs, setLogs] = useState([
    { timestamp: "2026-06-01 00:12:04", user: "Michael Dev", action: "Updated database string configurations." },
    { timestamp: "2026-06-01 00:15:22", user: "System", action: "zRAM high-priority swap allocated dynamically." }
  ]);

  // --- Handlers ---
  const handleAddProduct = (e) => {
    e.preventDefault();
    const productToAdd = {
      id: Date.now(),
      name: newProduct.name,
      basePrice: parseFloat(newProduct.basePrice),
      specs: newProduct.specs,
      countyPrices: newProduct.countyPrices,
      image: newProduct.uploadType === "offline" ? "Local File Uploaded" : newProduct.imageUrl
    };
    setProducts([...products, productToAdd]);
    // Reset form
    setNewProduct({ name: "", basePrice: "", specs: "", uploadType: "offline", imageFile: null, imageUrl: "", countyPrices: {} });
    alert("Product configured successfully on frontend!");
  };

  const handleDeleteProduct = (id) => {
    setProducts(products.filter(p => p.id !== id));
  };

  const handleCountyPriceChange = (county, val) => {
    setNewProduct({
      ...newProduct,
      countyPrices: { ...newProduct.countyPrices, [county]: parseFloat(val) || 0 }
    });
  };

  return (
    <div style={{ padding: "20px", fontFamily: "sans-serif", background: "#121212", color: "#fff", minHeight: "100vh" }}>
      <header style={{ borderBottom: "1px solid #333", paddingBottom: "15px", marginBottom: "20px" }}>
        <h2>MWEA HUB — Global Admin Control Panel</h2>
        <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
          <button onClick={() => setActiveTab("products")} style={tabStyle(activeTab === "products")}>Products & County Pricing</button>
          <button onClick={() => setActiveTab("blackfriday")} style={tabStyle(activeTab === "blackfriday")}>Black Friday Framing</button>
          <button onClick={() => setActiveTab("users")} style={tabStyle(activeTab === "users")}>User Control & Access</button>
          <button onClick={() => setActiveTab("logs")} style={tabStyle(activeTab === "logs")}>Security & System Logs</button>
        </div>
      </header>

      {/* ================= PRODUCTS & COUNTY PRICING TAB ================= */}
      {activeTab === "products" && (
        <div>
          <h3>Add New Product & Customize Regional Prices</h3>
          <form onSubmit={handleAddProduct} style={formStyle}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px" }}>
              <div>
                <label>Product Title:</label>
                <input type="text" value={newProduct.name} onChange={e => setNewProduct({...newProduct, name: e.target.value})} required style={inputStyle} />

                <label>Base Marketplace Price (Ksh):</label>
                <input type="number" value={newProduct.basePrice} onChange={e => setNewProduct({...newProduct, basePrice: e.target.value})} required style={inputStyle} />

                <label>Technical Specifications (Specs):</label>
                <textarea value={newProduct.specs} onChange={e => setNewProduct({...newProduct, specs: e.target.value})} placeholder="e.g., Core i7, 16GB RAM, NVMe SSD" required style={{...inputStyle, height: "80px"}} />

                <label>Image Upload Strategy:</label>
                <select value={newProduct.uploadType} onChange={e => setNewProduct({...newProduct, uploadType: e.target.value})} style={inputStyle}>
                  <option value="offline">Offline Storage (Local File Upload)</option>
                  <option value="online">Online CDN Link (URL String Input)</option>
                </select>

                {newProduct.uploadType === "offline" ? (
                  <input type="file" onChange={e => setNewProduct({...newProduct, imageFile: e.target.files[0]})} style={inputStyle} />
                ) : (
                  <input type="text" placeholder="https://example.com/pic.jpg" value={newProduct.imageUrl} onChange={e => setNewProduct({...newProduct, imageUrl: e.target.value})} style={inputStyle} />
                )}
              </div>

              {/* Kenya 47 Counties Price Overrides Box */}
              <div style={{ border: "1px solid #333", padding: "15px", borderRadius: "6px", background: "#1a1a1a" }}>
                <h4>Kenya County Pricing Adjustments (Optional Override)</h4>
                <p style={{ fontSize: "12px", color: "#aaa" }}>Leave empty to auto-fallback to the global Base Price.</p>
                <div style={{ maxHeight: "250px", overflowY: "scroll", paddingRight: "5px" }}>
                  {KENYA_COUNTIES.map((county, index) => (
                    <div key={county} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                      <span style={{ fontSize: "13px" }}>{index + 1}. {county} County:</span>
                      <input type="number" placeholder="Ksh (Override)" onChange={e => handleCountyPriceChange(county, e.target.value)} style={{ width: "120px", background: "#2a2a2a", color: "#fff", border: "1px solid #444", borderRadius: "4px", padding: "4px" }} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <button type="submit" style={{ marginTop: "15px", padding: "10px 20px", background: "#28a745", color: "#fff", border: "none", cursor: "pointer", borderRadius: "4px" }}>Deploy Product Configuration</button>
          </form>

          <h3 style={{ marginTop: "30px" }}>Live Active Stock Management</h3>
          <table style={{ width: "100%", borderCollapse: "collapse", background: "#1a1a1a" }}>
            <thead>
              <tr style={{ background: "#333", textAlign: "left" }}>
                <th style={tableHeaderStyle}>Product Info</th>
                <th style={tableHeaderHeaderStyle}>Base Price</th>
                <th style={tableHeaderHeaderStyle}>Specifications</th>
                <th style={tableHeaderHeaderStyle}>County Special Rates</th>
                <th style={tableHeaderHeaderStyle}>Action</th>
              </tr>
            </thead>
            <tbody>
              {products.map(p => (
                <tr key={p.id} style={{ borderBottom: "1px solid #333" }}>
                  <td style={tableCellStyle}><strong>{p.name}</strong></td>
                  <td style={tableCellStyle}>Ksh {p.basePrice}</td>
                  <td style={tableCellStyle}><small>{p.specs}</small></td>
                  <td style={tableCellStyle}>
                    {Object.keys(p.countyPrices).length > 0 ? `${Object.keys(p.countyPrices).length} Counties customized` : "Standard Nationwide Pricing"}
                  </td>
                  <td style={tableCellStyle}>
                    <button onClick={() => handleDeleteProduct(p.id)} style={{ background: "#dc3545", color: "#fff", border: "none", padding: "5px 10px", borderRadius: "3px", cursor: "pointer" }}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= BLACK FRIDAY FRAMING TAB ================= */}
      {activeTab === "blackfriday" && (
        <div style={panelCardStyle}>
          <h3>Black Friday Event Setup & Temporal Framing</h3>
          <div style={{ marginBottom: "15px" }}>
            <label style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <input type="checkbox" checked={blackFriday.isEnabled} onChange={e => setBlackFriday({...blackFriday, isEnabled: e.target.checked})} style={{ transform: "scale(1.2)" }} />
              <strong>Activate Black Friday System-Wide Discount Rules</strong>
            </label>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "15px" }}>
            <div>
              <label>Campaign Start Date & Time:</label>
              <input type="datetime-local" value={blackFriday.startDate} onChange={e => setBlackFriday({...blackFriday, startDate: e.target.value})} disabled={!blackFriday.isEnabled} style={inputStyle} />
            </div>
            <div>
              <label>Campaign Campaign Absolute Target End Time:</label>
              <input type="datetime-local" value={blackFriday.endDate} onChange={e => setBlackFriday({...blackFriday, endDate: e.target.value})} disabled={!blackFriday.isEnabled} style={inputStyle} />
            </div>
          </div>
          <div style={{ marginTop: "15px" }}>
            <label>Global Flat Rate Discount Percentage (%):</label>
            <input type="number" min="0" max="100" value={blackFriday.discountPercentage} onChange={e => setBlackFriday({...blackFriday, discountPercentage: parseInt(e.target.value) || 0})} disabled={!blackFriday.isEnabled} style={{...inputStyle, width: "200px"}} />
          </div>
          <p style={{ color: "#aaa", fontSize: "13px", marginTop: "10px" }}>
            * Setting these triggers forces the UI layers to apply temporary banner designs and live countdown frames automatically based on system clocks.
          </p>
        </div>
      )}

      {/* ================= USER CONTROLS TAB ================= */}
      {activeTab === "users" && (
        <div>
          <h3>User Accounts Controls & Security Rules</h3>
          <table style={{ width: "100%", borderCollapse: "collapse", background: "#1a1a1a" }}>
            <thead>
              <tr style={{ background: "#333", textAlign: "left" }}>
                <th style={tableHeaderStyle}>User Identity</th>
                <th style={tableHeaderHeaderStyle}>Email Context</th>
                <th style={tableHeaderHeaderStyle}>Assigned Role</th>
                <th style={tableHeaderHeaderStyle}>Current Status</th>
                <th style={tableHeaderHeaderStyle}>Control Action</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id} style={{ borderBottom: "1px solid #333" }}>
                  <td style={tableCellStyle}>{u.name}</td>
                  <td style={tableCellStyle}>{u.email}</td>
                  <td style={tableCellStyle}>
                    <select value={u.role} onChange={(e) => {
                      setUsers(users.map(user => user.id === u.id ? {...user, role: e.target.value} : user));
                    }} style={{ background: "#2a2a2a", color: "#fff", border: "1px solid #444", padding: "3px" }}>
                      <option value="User">User</option>
                      <option value="Admin">Admin</option>
                      <option value="Developer">Developer</option>
                    </select>
                  </td>
                  <td style={tableCellStyle}>
                    <span style={{ color: u.status === "Active" ? "#28a745" : "#dc3545" }}>{u.status}</span>
                  </td>
                  <td style={tableCellStyle}>
                    <button onClick={() => {
                      setUsers(users.map(user => user.id === u.id ? {...user, status: user.status === "Active" ? "Suspended" : "Active"} : user));
                    }} style={{ background: "#444", border: "1px solid #666", color: "#fff", padding: "4px 8px", borderRadius: "3px", cursor: "pointer" }}>
                      Toggle Active/Ban Status
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ================= SECURITY & SYSTEM LOGS TAB ================= */}
      {activeTab === "logs" && (
        <div>
          <h3>Operational Security Audits & Access Logs</h3>
          <div style={{ background: "#000", fontFamily: "monospace", padding: "15px", borderRadius: "5px", border: "1px solid #333", maxHeight: "400px", overflowY: "scroll" }}>
            {logs.map((log, i) => (
              <div key={i} style={{ marginBottom: "8px", color: "#00ff00" }}>
                <span style={{ color: "#888" }}>[{log.timestamp}]</span> <span style={{ color: "#00bcff" }}>{log.user}:</span> {log.action}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Minimal Clean Inline Styles for Quick Local Rendering
const tabStyle = (isActive) => ({
  background: isActive ? "#007bff" : "#2a2a2a",
  color: "#fff",
  border: "none",
  padding: "10px 15px",
  cursor: "pointer",
  borderRadius: "4px",
  fontWeight: isActive ? "bold" : "normal"
});

const formStyle = {
  background: "#1a1a1a",
  padding: "20px",
  borderRadius: "6px",
  border: "1px solid #333"
};

const inputStyle = {
  width: "100%",
  padding: "8px",
  margin: "6px 0 14px 0",
  background: "#2a2a2a",
  border: "1px solid #444",
  color: "#fff",
  borderRadius: "4px",
  display: "block"
};

const panelCardStyle = {
  background: "#1a1a1a",
  padding: "20px",
  borderRadius: "6px",
  border: "1px solid #333"
};

const tableHeaderStyle = { padding: "12px", color: "#aaa" };
const tableHeaderHeaderStyle = { padding: "12px", color: "#aaa" };
const tableCellStyle = { padding: "12px" };