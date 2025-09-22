import React, { useState, useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import JSZip from "jszip";
import { saveAs } from "file-saver";
import { doc, getDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { db } from "../firebase";
import OrderCard from "../components/Orders/orderCard"; // adjust path as needed
import OrderDetails from "../components/Orders/orderDetails";
import "./ordersPanel.scss";

function OrdersPanel({ orders, users, fetchOrders, resetSelectedOrder }) {
  const [orderStatusUpdates, setOrderStatusUpdates] = useState({});
  const [userDetails, setUserDetails] = useState({});
  const [previewToggles, setPreviewToggles] = useState({});
  const [tab, setTab] = useState('All');
  // Search
  const [searchTerm, setSearchTerm] = useState('');
  const [sortDirection, setSortDirection] = useState("asc");
  const [searchBy, setSearchBy] = useState(""); // 'name' | 'orderId' | 'imageName' | 'all'
  const [activeOrder, setActiveOrder] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedOrders, setSelectedOrders] = useState(new Set());

  // Helper to validate Firestore doc IDs
  const isValidDocId = (id) => typeof id === 'string' && id.trim() !== '' && !id.includes('/');

  const togglePreview = (orderId) => {
    setPreviewToggles((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  useEffect(() => {
    if (resetSelectedOrder) {
      setActiveOrder(false);
    }
  }, [resetSelectedOrder]);

  const handleDownloadAll = async (order) => {
    const zip = new JSZip();
    const customerIdRaw = order.customerId;
    const customerId = String(customerIdRaw ?? '').trim();
    let userData = {};
    if (isValidDocId(customerId)) {
      try {
        const docRef = doc(db, 'users', customerId);
        const docSnap = await getDoc(docRef);
        userData = docSnap.exists() ? docSnap.data() : {};
      } catch (e) {
        console.warn('Failed to fetch user for customerId', customerId, e);
      }
    } else {
      console.warn('Skipping invalid customerId for order', order?.id, customerIdRaw);
    }
    const folderName = userData.freshbooksClientId?.organization || userData.lastName || "order";
    const folder = zip.folder(folderName);

    await Promise.all(
      order.images.map(async (img, i) => {
        const response = await fetch(img.url || img);
        const blob = await response.blob();
        folder.file(`image-${i + 1}.png`, blob);
      })
    );

    const content = await zip.generateAsync({ type: "blob" });
    saveAs(content, `${folderName}.zip`);
  };

  useEffect(() => {
    const now = Date.now();
    localStorage.setItem("lastVisitedOrdersPage", now.toString());
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      const fetchUsers = async () => {
        const newUserDetails = { ...userDetails };
        // Normalize, validate, and de-duplicate customer IDs
        const uniqueIds = Array.from(
          new Set(
            orders
              .map((o) => o.customerId)
              .filter((id) => id !== null && id !== undefined)
              .map((id) => String(id).trim())
              .filter((id) => isValidDocId(id))
          )
        ).filter((id) => !newUserDetails[id]);

        if (!uniqueIds.length) return;

        const userFetches = uniqueIds.map(async (id) => {
          try {
            const docRef = doc(db, 'users', id);
            const docSnap = await getDoc(docRef);
            return { id, data: docSnap.exists() ? docSnap.data() : {} };
          } catch (err) {
            console.warn('User doc fetch failed for id', id, err);
            return { id, data: {} };
          }
        });

        const results = await Promise.all(userFetches);
        results.forEach(({ id, data }) => { newUserDetails[id] = data; });
        setUserDetails(newUserDetails);
      };
      if (orders.length > 0) fetchUsers();
    });
    return () => unsubscribe();
  }, [orders]);

  useEffect(() => {
    // Sort orders by createdAt descending before using them for initial statuses
    const sortedOrders = [...orders].sort((a, b) => {
      const aDate =
        a.createdAt?.toDate?.() ??
        (typeof a.createdAt === "string" ? new Date(a.createdAt) : null);
      const bDate =
        b.createdAt?.toDate?.() ??
        (typeof b.createdAt === "string" ? new Date(b.createdAt) : null);
      if (!aDate || !bDate) return 0;
      return bDate - aDate;
    });
    const initialStatuses = {};
    sortedOrders.forEach((order) => {
      initialStatuses[order.id] = order.status;
    });
    setOrderStatusUpdates(initialStatuses);
  }, [orders]);

  useEffect(() => {
    // Remove selections that are no longer present in the orders list
    const ids = new Set(orders.map(o => o.id));
    setSelectedOrders(prev => {
      const next = new Set();
      prev.forEach(id => { if (ids.has(id)) next.add(id); });
      return next;
    });
  }, [orders]);

  // Detect any pending orders older than 2 days
  const stalePendingOrders = orders.filter((o) => {
    const status = String(o.status || "").toLowerCase();
    if (status !== "pending") return false;
    const created = o.createdAt?.toDate?.() ?? new Date(o.createdAt);
    if (!(created instanceof Date) || isNaN(created)) return false;
    const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
    return Date.now() - created.getTime() > TWO_DAYS_MS;
  });

  const handleStatusChange = async (orderId, newStatus) => {
    try {
      setOrderStatusUpdates((prev) => ({
        ...prev,
        [orderId]: newStatus,
      }));

      const orderRef = doc(db, "orders", orderId);
      await updateDoc(orderRef, { status: newStatus });
      console.log(`✅ Order ${orderId} status updated to ${newStatus} in Firestore.`);
      if (typeof fetchOrders === 'function') {
        try {
          await fetchOrders();
        } catch (err) {
          console.error('Failed to refresh orders after status update:', err);
        }
      }
    } catch (error) {
      console.error(`❌ Failed to update order ${orderId} status:`, error);
    }
  };

  const handleDeleteOrder = async (orderId) => {
    const confirm = window.confirm('Delete this order? This cannot be undone.');
    if (!confirm) return;
    try {
      await deleteDoc(doc(db, 'orders', orderId));
      setSelectedOrders(prev => {
        const next = new Set(prev);
        next.delete(orderId);
        return next;
      });
      if (activeOrder && activeOrder.id === orderId) {
        setActiveOrder(null);
      }
      if (typeof fetchOrders === 'function') {
        try {
          await fetchOrders();
        } catch (err) {
          console.error('Failed to refresh orders after delete:', err);
        }
      }
    } catch (err) {
      console.error('Failed to delete order:', err);
      alert('Failed to delete order. Check console for details.');
    }
  };

  useEffect(() => {
    if (typeof fetchOrders !== 'function') return;
    const intervalId = setInterval(() => {
      Promise.resolve(fetchOrders()).catch((err) => {
        console.error('Periodic order refresh failed:', err);
      });
    }, 60_000);
    return () => clearInterval(intervalId);
  }, [fetchOrders]);

  const getImageName = (img) => {
    if (!img) return "";
    if (typeof img === "string") {
      try {
        const noQuery = img.split("?")[0];
        const lastSeg = noQuery.split("/").pop() || "";
        return lastSeg.toLowerCase();
      } catch (_) {
        return String(img).toLowerCase();
      }
    }
    if (typeof img === "object") {
      if (img.name) return String(img.name).toLowerCase();
      if (img.url) {
        const noQuery = img.url.split("?")[0];
        const lastSeg = noQuery.split("/").pop() || "";
        return lastSeg.toLowerCase();
      }
    }
    return "";
  };

  const getMatchLabels = (order) => {
    const labels = [];
    const s = searchTerm.toLowerCase().trim();
    if (!s) return labels;

    const user = userDetails[order.customerId];
    const fullName = user
      ? `${user.firstName || ""} ${user.lastName || ""}`.toLowerCase()
      : "";
    const companyName = user && user.freshbooksClientId?.organization
      ? String(user.freshbooksClientId.organization).toLowerCase()
      : "";
    const orderId = order.id?.toString().toLowerCase() ?? "";
    const hasName = fullName.includes(s) || companyName.includes(s);
    const hasOrderId = orderId.includes(s);
    const hasImageName = Array.isArray(order.pictures)
      ? order.pictures.some((img) => getImageName(img).includes(s))
      : false;

    const pushIf = (cond, text) => cond && labels.push(text);
    if (searchBy === "name") {
      pushIf(hasName, "Has matching name");
    } else if (searchBy === "orderId") {
      pushIf(hasOrderId, "Has matching order ID");
    } else if (searchBy === "imageName") {
      pushIf(hasImageName, "Has matching picture name");
    } else {
      pushIf(hasName, "Has matching name");
      pushIf(hasOrderId, "Has matching order ID");
      pushIf(hasImageName, "Has matching picture name");
    }

    return labels;
  };

  const getFilteredOrders = () => {
    const filteredOrders = orders
      .filter((order) => {
        const search = searchTerm.toLowerCase().trim();
        const user = userDetails[order.customerId];
        const fullName = user ? `${user.firstName || ''} ${user.lastName || ''}`.toLowerCase() : '';
        const companyName = user && user.freshbooksClientId?.organization ? String(user.freshbooksClientId.organization).toLowerCase() : '';
        const orderId = order.id?.toString().toLowerCase() ?? '';
        const matchesName = fullName.includes(search) || companyName.includes(search);
        const matchesOrderId = orderId.includes(search);
        const matchesImageName = Array.isArray(order.pictures) ? order.pictures.some((img) => {
          const str = typeof img === 'string' ? img : (img?.name || img?.url || '');
          return String(str).toLowerCase().includes(search);
        }) : false;
        const baseMatch = !search ? true : (searchBy === 'name' ? matchesName : searchBy === 'orderId' ? matchesOrderId : (matchesName || matchesOrderId || matchesImageName));

        const status = String(order.status || '').toLowerCase();
        const tabMatch = tab === 'Unfulfilled' ? status !== 'completed' : true;

        const statusValues = ['pending', 'downloaded', 'inprogress', 'completed', 'cancelled'];
        const statusFilterActive = searchBy === 'status' && statusValues.includes(String(sortDirection).toLowerCase());
        const matchesStatus = statusFilterActive ? status === String(sortDirection).toLowerCase() : true;

        return baseMatch && tabMatch && matchesStatus;
      })
      .sort((a, b) => {
        const aDate = a.createdAt?.toDate?.() ?? new Date(a.createdAt);
        const bDate = b.createdAt?.toDate?.() ?? new Date(b.createdAt);
        return bDate - aDate;
      });
    return filteredOrders;
  };

  const toggleSelectOrder = (orderId, checked) => {
    setSelectedOrders(prev => {
      const next = new Set(prev);
      if (checked) next.add(orderId); else next.delete(orderId);
      return next;
    });
  };

  const selectAllFiltered = (checked) => {
    const filtered = getFilteredOrders();
    setSelectedOrders(prev => {
      if (!checked) return new Set();
      const next = new Set(prev);
      filtered.forEach(o => next.add(o.id));
      return next;
    });
  };

  const handleDeleteSelected = async () => {
    const ids = Array.from(selectedOrders);
    if (!ids.length) {
      alert('No orders selected.');
      return;
    }
    const ok = window.confirm(`Delete ${ids.length} selected order${ids.length > 1 ? 's' : ''}? This cannot be undone.`);
    if (!ok) return;
    try {
      await Promise.all(ids.map(id => deleteDoc(doc(db, 'orders', id))));
      setSelectedOrders(new Set());
      await fetchOrders?.();
      console.log(`🗑️ Deleted ${ids.length} order(s).`);
    } catch (err) {
      console.error('Bulk delete failed:', err);
      alert('Failed to delete some orders. Check console for details.');
    }
  };

  return (
    <div className="op-page">
      <div className="op-shell">
        <header className="op-header">
          <h1>Orders</h1>
          <div className="op-header__right">
            <button className="op-btn">Export</button>
            <button className="op-btn" onClick={handleDeleteSelected} disabled={selectedOrders.size === 0}>
              More actions{selectedOrders.size ? ` • Delete (${selectedOrders.size})` : ''}
            </button>
            <button className="op-btn op-btn--primary">Create order</button>
          </div>
        </header>

        <div className="op-tabs">
          {['All', 'Unfulfilled', 'Unpaid', 'Open', 'Closed'].map((t) => (
            <button key={t} className={`op-tab ${tab === t ? 'is-active' : ''}`} onClick={() => setTab(t)}>{t}</button>
          ))}
        </div>

        <div className="op-toolbar">
          <div className="op-toolbar__left">
            <button onClick={fetchOrders} className="op-btn op-btn--ghost">Refresh</button>
            <div className="op-search">
              <svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0016 9.5 6.5 6.5 0 109.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 5 1.5-1.5-5-5zM9.5 14C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" /></svg>
              <input
                placeholder="Search"
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setCurrentPage(1); }}
              />
            </div>
          </div>
          <div className="op-toolbar__right">
            <select
              value={searchBy}
              onChange={(e) => { const val = e.target.value; setSearchBy(val); setSortDirection(val === 'status' ? 'pending' : 'asc'); }}
            >
              <option value="">Filter by...</option>
              <option value="orderId">Order ID</option>
              <option value="name">Name</option>
              <option value="status">Status</option>
            </select>
            {searchBy && searchBy !== 'name' && (
              <select className="second-filter" value={sortDirection} onChange={(e) => setSortDirection(e.target.value)}>
                {searchBy === 'status' ? (
                  <>
                    <option value="pending">Pending</option>
                    <option value="downloaded">Downloaded</option>
                    <option value="inProgress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </>
                ) : (
                  <>
                    <option value="asc">Ascending</option>
                    <option value="desc">Descending</option>
                  </>
                )}
              </select>
            )}
          </div>
        </div>

        {/* content area: list OR details */}
        {!activeOrder ? (
          (() => {
            const filteredOrders = getFilteredOrders();
            const itemsPerPage = 20;
            const totalPages = Math.ceil(filteredOrders.length / itemsPerPage) || 1;
            const page = Math.min(currentPage, totalPages);
            const paginated = filteredOrders.slice((page - 1) * itemsPerPage, page * itemsPerPage);

            const allFilteredSelected = filteredOrders.length > 0 && filteredOrders.every(o => selectedOrders.has(o.id));

            return (
              <div className="op-table">
                <div className="op-head">
                  <div className="op-cell op-cell--check">
                    <input
                      type="checkbox"
                      aria-label="select all"
                      checked={allFilteredSelected}
                      onChange={(e) => selectAllFiltered(e.target.checked)}
                    />
                  </div>
                  <div className="op-cell op-cell--order">Order</div>
                  <div className="op-cell op-cell--date">Date</div>
                  <div className="op-cell op-cell--customer">Customer</div>
                  <div className="op-cell op-cell--total">Total</div>
                  <div className="op-cell op-cell--items">Items</div>
                  <div className="op-cell op-cell--fulfillment">Fulfilment</div>
                  <div className="op-cell op-cell--payment">Payment</div>
                  <div className="op-cell op-cell--action">Action</div>
                </div>

                {paginated.map((order) => {
                  const user = userDetails[order.customerId];
                  const customerName =
                    user?.freshbooksClientId?.organization || `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'Unnamed Customer';
                  const createdAt = order.createdAt?.toDate?.() || new Date(order.createdAt);
                  const selected = selectedOrders.has(order.id);
                  return (
                    <OrderCard
                      key={order.id}
                      order={{
                        ...order, customerName, createdAt,
                        avatarUrl: (user && (user.profileImageURL || user.profileImageUrl || user.photoURL)) || null,
                      }}
                      selected={selected}
                      onSelectChange={(checked) => toggleSelectOrder(order.id, checked)}
                      onClick={() => setActiveOrder({ ...order, customerName, customerData: userDetails[order.customerId] })}
                      onDelete={() => handleDeleteOrder(order.id)}
                    />
                  );
                })}

                <div className="op-pagination">
                  {Array.from({ length: totalPages }, (_, i) => (
                    <button key={i} className={page === i + 1 ? 'active' : ''} onClick={() => setCurrentPage(i + 1)}>
                      {i + 1}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()
        ) : (
          userDetails[activeOrder.customerId] ? (
            <div className="order-details-container">
              <OrderDetails
                selectedOrder={activeOrder}
                onBack={() => setActiveOrder(null)}
                handleStatusChange={handleStatusChange}
                currentStatus={orderStatusUpdates[activeOrder.id]}
                customerData={userDetails[activeOrder.customerId]}
              />
            </div>
          ) : (
            <div className="loading-container">Loading...</div>
          )
        )}
      </div>
    </div>
  );
}

export default OrdersPanel;
