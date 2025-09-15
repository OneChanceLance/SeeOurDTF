import React, { useState, useEffect } from "react";
import OrdersPanel from "./OrdersPanel";
import ImagesPanel from "./ImagesPanel";
import { getAuth } from "firebase/auth";
import { getDoc, doc, collection, getDocs, writeBatch, query, orderBy, limit, onSnapshot } from "firebase/firestore";
import { db } from "../firebase"; // adjust path as needed
import UsersPanel from "./UsersPanel"; // Import UsersPanel if needed
import CompaniesPanel from "./CompaniesPanel";
import InvoicesPanel from "./InvoicesPanel";
import DeveloperPanel from "./DeveloperPanel";
import "./AdminOrders.scss";

import { IoChevronDown, IoChevronForward, IoHammer, IoHammerOutline } from "react-icons/io5";
import {
  HiOutlineHome,
  HiOutlineShoppingBag,
  HiOutlineUsers,
  HiOutlineBuildingOffice2,
  HiOutlineDocumentText,
  HiMiniHome,
  HiMiniShoppingBag,
  HiMiniUsers,
  HiMiniBuildingOffice2,
  HiMiniDocumentText,
} from "react-icons/hi2";
// thinner, rounded strokes
const IconDashboard = ({ active }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
    <path
      d="M3 11h8V3H3v8zm10 10h8v-8h-8v8zM3 21h8v-6H3v6zm10-10h8V3h-8v8z"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconOrders = ({ active }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
    <path
      d="M7 3h10l1 3h2v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6h2l1-3z"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M8 11h8M8 15h6"
      stroke={active ? "#fff" : "currentColor"}
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
      opacity={active ? 0.9 : 0}
    />
  </svg>
);

// fixed React attrs + thinner stroke + even/centered icon
const IconUsers = ({ active }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
    {/* Head */}
    <circle
      cx="12"
      cy="8"
      r="3"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1}
    />
    {/* Body */}
    <path
      d="M5 19v-1a5 5 0 0 1 10 0v1a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1Z"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconInvoices = ({ active }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
    <path
      d="M7 3h7l4 4v14H7z"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M9 12h6M9 16h6"
      stroke={active ? "#fff" : "currentColor"}
      strokeWidth={1}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

function DashboardHome() {
  const [orders, setOrders] = React.useState([]);
  const [artOrders, setArtOrders] = React.useState([]);
  const [artUserDetails, setArtUserDetails] = React.useState({});
  const [userDetails, setUserDetails] = React.useState({});

  React.useEffect(() => {
    const q = query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(4));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const recent = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setOrders(recent);

      const fetchUserDetails = async (ordersList) => {
        const newUserDetails = {};
        const missingCustomerIds = ordersList
          .map(order => order.customerId)
          .filter((id, i, arr) => !newUserDetails[id] && arr.indexOf(id) === i);

        const userFetches = missingCustomerIds.map(async (id) => {
          const docRef = doc(db, "users", id);
          const docSnap = await getDoc(docRef);
          return {
            id,
            data: docSnap.exists() ? docSnap.data() : { firstName: "Loading", lastName: "" }
          };
        });

        Promise.all(userFetches).then((results) => {
          results.forEach(({ id, data }) => {
            newUserDetails[id] = data;
          });
          setUserDetails(newUserDetails);
        });
      };

      fetchUserDetails(recent);
    });

    return () => unsubscribe();
  }, []);

  React.useEffect(() => {
    const q = query(collection(db, "artOrders"), orderBy("createdAt", "desc"), limit(4));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const recent = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setArtOrders(recent);

      const fetchArtUserDetails = async (ordersList) => {
        const newUserDetails = {};
        const missingCustomerIds = ordersList
          .map(order => order.customerId)
          .filter((id, i, arr) => !newUserDetails[id] && arr.indexOf(id) === i);

        const userFetches = missingCustomerIds.map(async (id) => {
          const docRef = doc(db, "users", id);
          const docSnap = await getDoc(docRef);
          return {
            id,
            data: docSnap.exists() ? docSnap.data() : { firstName: "Loading", lastName: "" }
          };
        });

        Promise.all(userFetches).then((results) => {
          results.forEach(({ id, data }) => {
            newUserDetails[id] = data;
          });
          setArtUserDetails(newUserDetails);
        });
      };

      fetchArtUserDetails(recent);
    });

    return () => unsubscribe();
  }, []);

  // --- helpers to avoid optional chaining (for older mobile Safari) ---
  const getOrg = (user) => {
    if (!user) return null;
    const fb = user.freshbooksClientId;
    return fb && typeof fb === 'object' && fb.organization ? fb.organization : null;
  };
  const getFullName = (user) => {
    if (!user) return null;
    const first = typeof user.firstName === 'string' ? user.firstName : '';
    const last = typeof user.lastName === 'string' ? user.lastName : '';
    const name = `${first} ${last}`.trim();
    return name || null;
  };
  const getInitials = (name) => {
    if (!name) return '??';
    const parts = String(name).split(' ').filter(Boolean);
    const a = parts[0] ? parts[0][0].toUpperCase() : '';
    const b = parts.length > 1 ? parts[parts.length - 1][0].toUpperCase() : '';
    return (a + b) || a || 'A';
  };
  const toDateSafe = (ts) => {
    if (!ts) return null;
    if (typeof ts.toDate === 'function') { try { return ts.toDate(); } catch (e) { } }
    if (typeof ts === 'number') return new Date(ts);
    if (typeof ts.seconds === 'number') return new Date(ts.seconds * 1000);
    return null;
  };
  const fmtDate = (ts) => {
    const d = toDateSafe(ts);
    return d ? d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : null;
  };
  const getLocationLabel = (order) => {
    if (!order) return '-';
    if (order.location) return String(order.location);
    if (order.pickupLocation) return String(order.pickupLocation);
    if (order.city) return String(order.city);
    return '-';
  };
  const getItemsCount = (order) => {
    if (!order) return null;
    if (Array.isArray(order.items)) return order.items.length;
    if (Array.isArray(order.images)) return order.images.length;
    return null;
  };
  const getSheetSize = (order) => {
    if (!order) return null;
    const w = order.sheetWidthIn || order.sheetWidth || order.sheetWidthMm;
    const h = order.sheetHeightIn || order.sheetHeight || order.sheetHeightMm;
    if (w && h) {
      const hasIn = !!(order.sheetWidthIn || order.sheetHeightIn);
      return `${w}×${h}${hasIn ? ' in' : ''}`;
    }
    return null;
  };


  const SHOW_ART = false;

  return (
    <div className="ao-page">
      <div className="ao-shell">
        <div className="ao-grid">
          <section className="ao-card ao-card--orders">
            <div className="ao-card__header">
              <div className="ao-card__title">DTF Orders</div>
              <div className="ao-pill">{orders.length} new</div>
            </div>
            <div className="ao-list">
              {orders.map((order) => {
                const user = userDetails && userDetails[order.customerId];
                const org = getOrg(user);
                const fullname = getFullName(user);
                const customerName = org || fullname || 'Loading';
                const status = order.status || 'Pending';
                const statusKey = String(status).toLowerCase().replace(/\s+/g, '-');
                const dateLabel = fmtDate(order && order.createdAt) || '—';
                const locationLabel = getLocationLabel(order);
                const itemsCount = getItemsCount(order);
                const sizeLabel = getSheetSize(order);
                const initials = getInitials(customerName);
                return (
                  <div key={order.id} className="ao-order">
                    <div className="ao-order__avatar">{initials}</div>
                    <div className="ao-order__meta">
                      <div className="ao-order__name">{customerName}</div>
                      <div className="ao-order__line">
                        Location: {locationLabel} • Items: {itemsCount != null ? itemsCount : '—'}{sizeLabel ? ` • Size: ${sizeLabel}` : ''}
                      </div>
                      <div className="ao-order__sub">Order ID: {String(order.id).slice(0, 6)} • Created: {dateLabel}</div>
                    </div>
                    <div className="ao-order__right">
                      <span className={`ao-status ao-status--${statusKey}`}>{status}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {SHOW_ART && (
            <section className="ao-card">
              <div className="ao-card__header">
                <div className="ao-card__title">Art Orders</div>
                <div className="ao-pill">{artOrders.length} new</div>
              </div>
              <div className="ao-list">
                {artOrders.map((order) => {
                  const user = artUserDetails && artUserDetails[order.customerId];
                  const org = getOrg(user);
                  const fullname = getFullName(user);
                  const customerName = org || fullname || 'Loading';
                  const status = order.status || 'Pending';
                  const statusKey = String(status).toLowerCase().replace(/\s+/g, '-');
                  return (
                    <div key={order.id} className="ao-item">
                      <div className="ao-item__left">
                        <span className="ao-item__name">{customerName}</span>
                        <span className="ao-item__id">Order ID: {String(order.id).slice(0, 6)}</span>
                      </div>
                      <span className={`ao-status ao-status--${statusKey}`}>{status}</span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [stackedOrders, setStackedOrders] = useState([]);
  const [selectedPage, setSelectedPage] = useState("admin");
  const [users, setUsers] = useState([]);
  const [isAuthorized, setIsAuthorized] = useState(null);
  const [newOrderCount, setNewOrderCount] = useState(0);
  const [newArtOrderCount, setNewArtOrderCount] = useState(0);
  const [resetSelectedOrder, setResetSelectedOrder] = useState(false);
  const [siteBanner, setSiteBanner] = useState(null);

  const [lastKnownOrderTimestamp, setLastKnownOrderTimestamp] = useState(() => {
    return parseInt(localStorage.getItem("lastKnownOrderTimestamp") || "0", 10);
  });

  const setupOrdersPolling = async () => {
    try {
      const snapshot = await getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc")));
      const ordersData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
      }));
      setOrders(ordersData);

      let latestTimestamp = 0;
      const lastKnown = parseInt(localStorage.getItem("lastKnownOrderTimestamp") || "0", 10);
      const newOrders = [];

      for (const doc of snapshot.docs) {
        const data = doc.data();
        const createdAt = data.createdAt?.toMillis?.();
        if (createdAt > latestTimestamp) latestTimestamp = createdAt;
        if (createdAt && createdAt > lastKnown) {
          newOrders.push({ id: doc.id, ...data });
        }
      }

      if (newOrders.length > 0 && Notification.permission === "granted") {
        new Notification("🧾 New DTF Order", {
          body: `${newOrders.length} new order${newOrders.length > 1 ? "s" : ""} received!`,
          icon: "/order-icon.png",
        });
      }

      if (latestTimestamp > lastKnown) {
        localStorage.setItem("lastKnownOrderTimestamp", latestTimestamp.toString());
      }

      setNewOrderCount(newOrders.length);
    } catch (error) {
      console.error("❌ Failed to fetch orders:", error);
    }
  };

  // Delete all orders function
  const deleteAllOrders = async () => {
    try {
      const snapshot = await getDocs(collection(db, "orders"));
      const batch = writeBatch(db);
      if (!window.confirm("Are you sure you want to delete ALL orders? This action cannot be undone.")) {
        return;
      }
      snapshot.forEach((doc) => {
        batch.delete(doc.ref);
      });
      await batch.commit();
      console.log("✅ All orders deleted.");
      setupOrdersPolling(); // Refresh the orders list
    } catch (error) {
      console.error("❌ Failed to delete all orders:", error);
    }
  };

  useEffect(() => {
    const auth = getAuth();
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        setIsAuthorized(false);
        return;
      }

      try {
        const snap = await getDoc(doc(db, "users", user.uid));
        const data = snap.data();
        if (data?.role === 1) {
          setIsAuthorized(true);
        } else {
          setIsAuthorized(false);
        }
      } catch (error) {
        console.error("Failed to fetch user role:", error);
        setIsAuthorized(false);
      }
      // Set up orders polling after auth state is determined
      return () => {
        unsubscribe();
      };
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const fetchArtOrders = async () => {
      try {
        const snapshot = await getDocs(query(collection(db, "artOrders"), orderBy("createdAt", "desc")));
        const ordersData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
        }));
        const lastVisit = parseInt(localStorage.getItem("lastVisitedArtOrdersPage") || "0", 10);
        const newOrders = ordersData.filter(order => {
          const createdAt = order.createdAt?.toMillis?.();
          return createdAt && createdAt > lastVisit;
        });
        setNewArtOrderCount(newOrders.length);
      } catch (error) {
        console.error("❌ Failed to fetch art orders:", error);
      }
    };

    fetchArtOrders();
  }, []);

  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "users"));
        const usersData = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        // Sort users by last name (assuming name is "First Last")
        usersData.sort((a, b) => {
          const getLastName = name => (name || "").split(" ").slice(-1)[0].toLowerCase();
          return getLastName(a.name).localeCompare(getLastName(b.name));
        });
        setUsers(usersData);
      } catch (error) {
        console.error("Error fetching users:", error);
      }

    };
    fetchUsers()
  }, []);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const querySnapshot = await getDocs(collection(db, "orders"));
        const orderData = querySnapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }));
        setOrders(orderData);
      } catch (error) {
        console.error("Error fetching orders:", error);
      }

    };
    fetchOrders()
  }, []);

  useEffect(() => {
    if (users.length === 0) return;

    const fetchStackedOrders = async () => {
      try {
        const snapshot = await getDocs(collection(db, "stackedOrders"));
        const stacked = snapshot.docs.map((docSnap) => {
          const orderData = docSnap.data();
          const userData = users.find((u) => u.id === docSnap.id) || null;

          const customerName =
            userData?.freshbooksClientId?.organization ||
            `${userData?.firstName || ""} ${userData?.lastName || ""}`.trim() ||
            "Unnamed Customer";

          return {
            id: docSnap.id,
            customerName,
            ...orderData,
          };
        });

        console.log("📦 Fetched stacked orders:", stacked);
        setStackedOrders(stacked);
      } catch (error) {
        console.error("❌ Failed to fetch stacked orders:", error);
      }
    };

    fetchStackedOrders();
  }, [users]);

  // Request notification permission on mount
  useEffect(() => {
    if (Notification.permission !== "granted") {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    if (resetSelectedOrder) {
      setResetSelectedOrder(false);
    }
  }, [resetSelectedOrder]);

  useEffect(() => {
    // Live banner that shows above the navbar (editable in Developer panel)
    const unsub = onSnapshot(
      doc(db, "adminSettings", "siteBanner"),
      (snap) => {
        setSiteBanner(snap.exists() ? snap.data() : null);
      },
      (err) => {
        console.error("🔔 Banner subscription failed:", err);
        if (err?.code === "permission-denied") {
          // Hide banner instead of throwing noisy errors in UI
          setSiteBanner(null);
        }
      }
    );
    return () => unsub();
  }, []);

  if (isAuthorized === false) {
    return (
      <h4 style={{ padding: "1rem" }}>Page Not Found</h4>
    );
  }

  if (isAuthorized === true) {
    return (
      <div className="admin-container">
        <nav className="sidebar">
          <div className="nav-list">
            <button
              className={`nav-item ${selectedPage === 'admin' ? 'active' : ''}`}
              onClick={() => setSelectedPage('admin')}
            >
              <span className="nav-icon">
                {selectedPage === 'admin' ? <HiMiniHome /> : <HiOutlineHome />}
              </span>
              <span>Dashboard</span>
            </button>
            {/* Accordion Orders Button */}
            <div className="nav-accordion">
              <button
                className={`nav-item ${['orders', 'artOrders'].includes(selectedPage) ? 'active' : ''}`}
                onClick={() => setSelectedPage(selectedPage === 'orders' || selectedPage === 'artOrders' ? '' : 'orders')}
                aria-expanded={['orders', 'artOrders'].includes(selectedPage)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="nav-icon">
                    {['orders', 'artOrders'].includes(selectedPage)
                      ? <HiMiniShoppingBag />
                      : <HiOutlineShoppingBag />}
                  </span>
                  <span>Orders</span>
                </span>
                <span style={{ marginLeft: 8 }}>
                  {['orders', 'artOrders'].includes(selectedPage) ? (
                    <IoChevronDown />
                  ) : (
                    <IoChevronForward />
                  )}
                </span>
              </button>
              {['orders', 'artOrders'].includes(selectedPage) && (
                <div className="nav-sublist">
                  <button
                    className={`nav-subitem ${selectedPage === 'orders' ? 'active' : ''}`}
                    onClick={() => { setSelectedPage('orders'); setupOrdersPolling(); setResetSelectedOrder(true); }}
                  >
                    Direct-To-Film
                    {newOrderCount > 0 && (
                      <span className="badge">{newOrderCount}</span>
                    )}
                  </button>
                  <button
                    className={`nav-subitem ${selectedPage === 'artOrders' ? 'active' : ''}`}
                    onClick={() => setSelectedPage('artOrders')}
                  >
                    Art
                    {newArtOrderCount > 0 && (
                      <span className="badge">{newArtOrderCount}</span>
                    )}
                  </button>
                </div>
              )}
            </div>
            <div className="nav-accordion">
              <button
                className={`nav-item ${['clients', 'companies'].includes(selectedPage) ? 'active' : ''}`}
                onClick={() => setSelectedPage(['clients', 'companies'].includes(selectedPage) ? '' : 'clients')}
                aria-expanded={['clients', 'companies'].includes(selectedPage)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="nav-icon">
                    {['clients', 'companies'].includes(selectedPage)
                      ? <HiMiniUsers />
                      : <HiOutlineUsers />}
                  </span>
                  <span>Customers</span>
                </span>
                <span style={{ marginLeft: 8 }}>
                  {['clients', 'companies'].includes(selectedPage) ? (
                    <IoChevronDown />
                  ) : (
                    <IoChevronForward />
                  )}
                </span>
              </button>
              {['clients', 'companies'].includes(selectedPage) && (
                <div className="nav-sublist">
                  <button
                    className={`nav-subitem ${selectedPage === 'clients' ? 'active' : ''}`}
                    onClick={() => { setSelectedPage('clients'); }}
                  >
                    Clients
                  </button>
                  <button
                    className={`nav-subitem ${selectedPage === 'companies' ? 'active' : ''}`}
                    onClick={() => setSelectedPage('companies')}
                  >
                    Companies
                  </button>
                </div>
              )}
            </div>
            <button
              className={`nav-item ${selectedPage === 'invoices' ? 'active' : ''}`}
              onClick={() => setSelectedPage('invoices')}
            >
              <span className="nav-icon">
                {selectedPage === 'invoices' ? <HiMiniDocumentText /> : <HiOutlineDocumentText />}
              </span>
              <span>Invoices</span>
            </button>
            <button
              className={`nav-item ${selectedPage === 'developer' ? 'active' : ''}`}
              onClick={() => setSelectedPage('developer')}
            >
              <span className="nav-icon">
                {selectedPage === 'developer' ? <IoHammer /> : <IoHammerOutline />}
              </span>
              <span>Developer</span>
            </button>
          </div>
        </nav>

        <div className="main-content">
          {selectedPage === 'admin' && <DashboardHome />}
          {selectedPage === 'orders' && (
            <OrdersPanel
              key="orders-panel"
              orders={orders}
              users={users}
              fetchOrders={setupOrdersPolling}
              resetSelectedOrder={resetSelectedOrder}
            />
          )}
          {selectedPage === 'artOrders' && <ImagesPanel />}
          {selectedPage === 'users' && <UsersPanel />}
          {selectedPage === 'clients' && <UsersPanel />}
          {selectedPage === 'companies' && <CompaniesPanel />}
          {selectedPage === 'invoices' && (
            <InvoicesPanel users={users} stackedOrders={stackedOrders} orders={orders} />
          )}

          {selectedPage === 'developer' && <DeveloperPanel />}
        </div>
      </div>
    );
  }

  return null;
}

