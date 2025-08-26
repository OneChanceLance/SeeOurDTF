import React, { useEffect, useState } from "react";
import { db } from "../firebase";
import { collection, query, orderBy, limit, onSnapshot, doc, getDoc } from "firebase/firestore";

function AdminPanel() {
  const [orders, setOrders] = useState([]);
  const [artOrders, setArtOrders] = useState([]);
  const [artUserDetails, setArtUserDetails] = useState({});
  const [userDetails, setUserDetails] = useState({});

  useEffect(() => {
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

        const results = await Promise.all(userFetches);
        results.forEach(({ id, data }) => {
          newUserDetails[id] = data;
        });
        setUserDetails(newUserDetails);
      };

      fetchUserDetails(recent);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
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

        const results = await Promise.all(userFetches);
        results.forEach(({ id, data }) => {
          newUserDetails[id] = data;
        });
        setArtUserDetails(newUserDetails);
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

  // --- theme & styles ---
  const ACCENT = '#94C940';
  const STATUS_STYLES = {
    Pending: { bg: 'rgba(240,173,78,0.18)', fg: '#f0ad4e' },
    Downloaded: { bg: 'rgba(91,192,222,0.18)', fg: '#5bc0de' },
    'In Progress': { bg: 'rgba(2,117,216,0.18)', fg: '#0275d8' },
    Completed: { bg: 'rgba(92,184,92,0.18)', fg: '#5cb85c' },
    Cancelled: { bg: 'rgba(217,83,79,0.18)', fg: '#d9534f' },
    default: { bg: 'rgba(148,196,64,0.15)', fg: ACCENT },
  };

  const styles = {
    page: {
      minHeight: '100vh',
      background: '#ffffff',
      padding: '28px 20px',
    },
    shell: { maxWidth: 1200, margin: '0 auto' },
    header: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16 },
    title: { color: '#0f172a', fontWeight: 800, fontSize: 28, letterSpacing: 0.3 },
    subtitle: { color: '#475569', fontSize: 14 },
    grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 },
    card: {
      background: '#ffffff',
      border: '1px solid #e5e7eb',
      borderRadius: 14,
      boxShadow: '0 8px 20px rgba(2,6,23,0.06)',
      padding: 16,
      color: '#0f172a',
    },
    cardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
    cardTitle: { fontSize: 18, fontWeight: 700 },
    countPill: {
      padding: '4px 10px',
      borderRadius: 999,
      border: '1px solid #e5e7eb',
      background: '#f1f5f9',
      color: '#334155',
      fontSize: 12,
      fontWeight: 600,
    },
    list: { display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 },
    item: {
      display: 'grid',
      gridTemplateColumns: '1fr auto',
      alignItems: 'center',
      padding: '12px 12px',
      borderRadius: 12,
      background: '#ffffff',
      border: '1px solid #e5e7eb',
      minHeight: 84,
    },
    left: { display: 'flex', flexDirection: 'column', gap: 4 },
    name: { fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
    orderId: { color: '#64748b', fontSize: 12 },
    statusPill: {
      padding: '6px 10px',
      borderRadius: 999,
      fontSize: 12,
      fontWeight: 700,
      textTransform: 'none',
      letterSpacing: 0.3,
    },
    dtfCard: {
      background: '#ffffff',
      border: '1px solid #e5e7eb',
      borderRadius: 14,
      boxShadow: '0 8px 20px rgba(2,6,23,0.06)',
      padding: 16,
      color: '#0f172a',
    },
    dtfItem: {
      display: 'grid',
      gridTemplateColumns: '44px 1fr auto',
      alignItems: 'center',
      gap: 12,
      padding: '12px 12px',
      borderRadius: 12,
      border: '1px solid #e5e7eb',
      background: '#ffffff',
      minHeight: 92,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: '50%',
      background: '#f1f5f9',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontWeight: 800,
      color: '#334155',
      border: '1px solid #e5e7eb',
    },
    metaCol: { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 },
    line1: { fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
    line2: { color: '#475569', fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
    line3: { color: '#64748b', fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
    statusRight: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 },
    statusPillLight: { padding: '6px 10px', borderRadius: 999, fontSize: 12, fontWeight: 700, letterSpacing: 0.3 },
  };

  const SHOW_ART = false;

  return (
    <div style={styles.page}>
      <div style={styles.shell}>
        <div style={styles.grid}>
          <section style={styles.dtfCard}>
            <div style={styles.cardHeader}>
              <div style={styles.cardTitle}>DTF Orders</div>
              <div style={styles.countPill}>{orders.length} new</div>
            </div>
            <div style={styles.list}>
              {orders.map((order) => {
                const user = userDetails && userDetails[order.customerId];
                const org = getOrg(user);
                const fullname = getFullName(user);
                const customerName = org || fullname || 'Loading';
                const status = order.status || 'Pending';
                const st = STATUS_STYLES[status] || STATUS_STYLES.default;
                const dateLabel = fmtDate(order && order.createdAt) || '—';
                const locationLabel = getLocationLabel(order);
                const itemsCount = getItemsCount(order);
                const sizeLabel = getSheetSize(order);
                const initials = getInitials(customerName);
                return (
                  <div key={order.id} style={styles.dtfItem}>
                    <div style={styles.avatar}>{initials}</div>
                    <div style={styles.metaCol}>
                      <div style={styles.line1}>{customerName}</div>
                      <div style={styles.line2}>
                        Location: {locationLabel} • Items: {itemsCount != null ? itemsCount : '—'}{sizeLabel ? ` • Size: ${sizeLabel}` : ''}
                      </div>
                      <div style={styles.line3}>
                        Order ID: {String(order.id).slice(0, 6)} • Created: {dateLabel}
                      </div>
                    </div>
                    <div style={styles.statusRight}>
                      <span style={{ ...styles.statusPillLight, background: st.bg, color: st.fg }}>{status}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {SHOW_ART && (
            <section style={styles.card}>
              <div style={styles.cardHeader}>
                <div style={styles.cardTitle}>Art Orders</div>
                <div style={styles.countPill}>{artOrders.length} new</div>
              </div>
              <div style={styles.list}>
                {artOrders.map((order) => {
                  const user = artUserDetails && artUserDetails[order.customerId];
                  const org = getOrg(user);
                  const fullname = getFullName(user);
                  const customerName = org || fullname || 'Loading';
                  const status = order.status || 'Pending';
                  const st = STATUS_STYLES[status] || STATUS_STYLES.default;
                  return (
                    <div key={order.id} style={styles.item}>
                      <div style={styles.left}>
                        <span style={styles.name}>{customerName}</span>
                        <span style={styles.orderId}>Order ID: {String(order.id).slice(0, 6)}</span>
                      </div>
                      <span style={{ ...styles.statusPill, background: st.bg, color: st.fg }}>{status}</span>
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

export default AdminPanel;