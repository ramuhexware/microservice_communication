import React, { useState, useEffect, useRef } from 'react';

function App() {
  const [orderForm, setOrderForm] = useState({
    item: 'Premium Laptop',
    quantity: 1,
    customerEmail: 'customer@example.com'
  });

  const [orders, setOrders] = useState([]);
  const [inventory, setInventory] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [logs, setLogs] = useState([
    { text: 'System Initialized. Awaiting checkout simulation.', type: 'info', service: 'System', timestamp: new Date().toLocaleTimeString() }
  ]);
  const [serviceStatus, setServiceStatus] = useState({
    order: 'offline',
    inventory: 'offline',
    notification: 'offline',
    kafka: 'offline'
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeFlowStep, setActiveFlowStep] = useState(null);
  const logsEndRef = useRef(null);

  // Auto-scroll logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Add a log helper
  const addLog = (text, type = 'info', service = 'System') => {
    setLogs(prev => [
      ...prev,
      { text, type, service, timestamp: new Date().toLocaleTimeString() }
    ]);
  };

  // Poll health and data
  useEffect(() => {
    const fetchData = async () => {
      // 1. Check health and Kafka connection status
      let orderStat = 'offline';
      let kafkaStat = 'offline';
      try {
        const res = await fetch('http://localhost:5001/orders/health');
        if (res.ok) {
          const data = await res.json();
          orderStat = 'online';
          kafkaStat = data.kafkaConnected ? 'online' : 'mocked';
        }
      } catch (e) {
        orderStat = 'offline';
      }

      let invStat = 'offline';
      try {
        const res = await fetch('http://localhost:5002/inventory/health');
        if (res.ok) invStat = 'online';
      } catch (e) {
        invStat = 'offline';
      }

      let notifStat = 'offline';
      try {
        const res = await fetch('http://localhost:5003/notifications/health');
        if (res.ok) notifStat = 'online';
      } catch (e) {
        notifStat = 'offline';
      }

      setServiceStatus({
        order: orderStat,
        inventory: invStat,
        notification: notifStat,
        kafka: kafkaStat
      });

      // 2. Fetch database records if online
      if (orderStat === 'online') {
        try {
          const res = await fetch('http://localhost:5001/orders');
          if (res.ok) {
            const data = await res.json();
            setOrders(data);
          }
        } catch (e) {
          console.error('Error fetching orders:', e);
        }
      }

      if (invStat === 'online') {
        try {
          const res = await fetch('http://localhost:5002/inventory');
          if (res.ok) {
            const data = await res.json();
            setInventory(data);
          }
        } catch (e) {
          console.error('Error fetching inventory:', e);
        }
      }

      if (notifStat === 'online') {
        try {
          const res = await fetch('http://localhost:5003/notifications');
          if (res.ok) {
            const data = await res.json();
            setNotifications(data);
          }
        } catch (e) {
          console.error('Error fetching notifications:', e);
        }
      }
    };

    fetchData();
    const interval = setInterval(fetchData, 3000);
    return () => clearInterval(interval);
  }, []);

  // Place order handler
  const handleSimulateCheckout = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    addLog(`[Checkout Form] Initializing order request: ${orderForm.quantity}x ${orderForm.item}`, 'info', 'UI');

    // Run dynamic visual tracer flow step-by-step
    try {
      // Step 1: UI -> Order Service
      setActiveFlowStep('DASHBOARD_TO_ORDER');
      addLog('POST http://localhost:5001/orders - Dispatched to Order Service', 'info', 'CLIENT');
      await new Promise(r => setTimeout(r, 900));

      // Step 2: Order Service -> Payment Gateway
      setActiveFlowStep('ORDER_TO_PAYMENT');
      addLog('POST https://jsonplaceholder.typicode.com/posts - Requesting external payment gateway auth', 'info', 'ORDER-SERVICE');
      await new Promise(r => setTimeout(r, 900));
      addLog('Payment authorized: HTTP 201 Created (Transaction ID: ' + Math.random().toString(36).substring(7).toUpperCase() + ')', 'success', 'EXT-PAYMENT');

      // Step 3: Order Service -> Inventory Service
      setActiveFlowStep('ORDER_TO_INVENTORY');
      addLog(`POST http://localhost:5002/inventory/reserve - Requesting stock check & reservation`, 'info', 'ORDER-SERVICE');
      await new Promise(r => setTimeout(r, 900));

      // Execute actual POST request to back-end to place the order
      const response = await fetch('http://localhost:5001/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(orderForm)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'Inventory reservation or payment failed');
      }

      addLog(`Stock reserved and order successfully stored. Remaining inventory updated.`, 'success', 'INVENTORY-SERVICE');

      // Step 4: Order Service -> Kafka
      setActiveFlowStep('ORDER_TO_KAFKA');
      const kafkaModeMsg = serviceStatus.kafka === 'online'
        ? 'Publishing OrderCreatedEvent to Kafka topic "order-events"'
        : 'Kafka offline: Routing Event via LocalHttpEventPublisher fallback';
      addLog(kafkaModeMsg, 'info', 'ORDER-SERVICE');
      await new Promise(r => setTimeout(r, 900));
      addLog(`Message committed to topic "order-events" successfully.`, 'success', 'KAFKA-BROKER');

      // Step 5: Kafka -> Notification Service
      setActiveFlowStep('KAFKA_TO_NOTIFICATION');
      const consumeModeMsg = serviceStatus.kafka === 'online'
        ? '@KafkaListener received OrderCreatedEvent asynchronously'
        : 'Notification Service received fallback HTTP Mock-Event';
      addLog(consumeModeMsg, 'info', 'NOTIFICATION-SERVICE');
      await new Promise(r => setTimeout(r, 900));
      addLog(`Alert generated. Simulated email notification sent to ${orderForm.customerEmail}`, 'success', 'NOTIFICATION-SERVICE');

      // Finalize
      setActiveFlowStep(null);
      addLog(`Order complete! Order ID: ${result.orderId}`, 'success', 'UI');

      // Reload databases immediately
      const ordersRes = await fetch('http://localhost:5001/orders');
      if (ordersRes.ok) setOrders(await ordersRes.json());
      const invRes = await fetch('http://localhost:5002/inventory');
      if (invRes.ok) setInventory(await invRes.json());
      const notifRes = await fetch('http://localhost:5003/notifications');
      if (notifRes.ok) setNotifications(await notifRes.json());

    } catch (err) {
      setActiveFlowStep(null);
      addLog(`Simulation aborted! Error: ${err.message}`, 'error', 'System');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '40px 20px' }}>
      
      {/* Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '32px' }}>
        <div>
          <h1 className="gradient-text" style={{ fontSize: '2.5rem', fontWeight: 700 }}>RapidX Microservices</h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>
            Java Spring Boot 3.x • RestClient Synchronous Calls • Asynchronous Spring Kafka Communication
          </p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <div className={`status-badge ${serviceStatus.order}`}>Order: {serviceStatus.order}</div>
          <div className={`status-badge ${serviceStatus.inventory}`}>Inventory: {serviceStatus.inventory}</div>
          <div className={`status-badge ${serviceStatus.notification}`}>Notification: {serviceStatus.notification}</div>
          <div className={`status-badge ${serviceStatus.kafka === 'online' ? 'online' : serviceStatus.kafka === 'mocked' ? 'mocked' : 'offline'}`}>
            Kafka: {serviceStatus.kafka}
          </div>
        </div>
      </header>

      {/* Grid Layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '24px', marginBottom: '32px' }}>
        
        {/* Left: Simulation Control Form */}
        <div className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <h2 style={{ fontSize: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
            Simulate Checkout Flow
          </h2>
          <form onSubmit={handleSimulateCheckout} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Select Product</label>
              <select
                value={orderForm.item}
                onChange={e => setOrderForm(prev => ({ ...prev, item: e.target.value }))}
                style={{
                  padding: '10px',
                  borderRadius: '8px',
                  backgroundColor: '#111827',
                  border: '1px solid var(--border-color)',
                  color: 'white'
                }}
              >
                <option value="Premium Laptop">Premium Laptop ($1299.99)</option>
                <option value="Smart Watch">Smart Watch ($249.99)</option>
                <option value="Wireless Earbuds">Wireless Earbuds ($79.99)</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Quantity</label>
              <input
                type="number"
                min="1"
                max="5"
                value={orderForm.quantity}
                onChange={e => setOrderForm(prev => ({ ...prev, quantity: parseInt(e.target.value) || 1 }))}
                style={{
                  padding: '10px',
                  borderRadius: '8px',
                  backgroundColor: '#111827',
                  border: '1px solid var(--border-color)',
                  color: 'white'
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Customer Email</label>
              <input
                type="email"
                required
                value={orderForm.customerEmail}
                onChange={e => setOrderForm(prev => ({ ...prev, customerEmail: e.target.value }))}
                style={{
                  padding: '10px',
                  borderRadius: '8px',
                  backgroundColor: '#111827',
                  border: '1px solid var(--border-color)',
                  color: 'white'
                }}
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting || serviceStatus.order === 'offline'}
              style={{
                marginTop: '10px',
                padding: '12px',
                borderRadius: '8px',
                backgroundColor: serviceStatus.order === 'offline' ? '#1f2937' : '#4f46e5',
                color: 'white',
                fontWeight: 600,
                border: 'none',
                cursor: serviceStatus.order === 'offline' ? 'not-allowed' : 'pointer',
                boxShadow: serviceStatus.order === 'offline' ? 'none' : '0 4px 14px rgba(99, 102, 241, 0.4)',
                transition: 'background-color 0.2s'
              }}
            >
              {isSubmitting ? 'Simulating...' : serviceStatus.order === 'offline' ? 'Order Service Offline' : 'Submit Order'}
            </button>
          </form>
        </div>

        {/* Right: Flowchart Visualizer */}
        <div className="glass-panel" style={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
          <h2 style={{ fontSize: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', marginBottom: '16px' }}>
            System Architecture Tracing
          </h2>

          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '300px' }}>
            <svg width="100%" height="320" viewBox="0 0 800 320" style={{ maxWidth: '800px' }}>
              <defs>
                <linearGradient id="activeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#818cf8" />
                  <stop offset="100%" stopColor="#4f46e5" />
                </linearGradient>
              </defs>

              {/* Connections (Background lines) */}
              <line x1="100" y1="160" x2="200" y2="160" stroke="#1f2937" strokeWidth="2" />
              <line x1="250" y1="120" x2="250" y2="70" stroke="#1f2937" strokeWidth="2" />
              <line x1="250" y1="200" x2="250" y2="250" stroke="#1f2937" strokeWidth="2" />
              <line x1="300" y1="160" x2="420" y2="160" stroke="#1f2937" strokeWidth="2" />
              <line x1="520" y1="160" x2="620" y2="160" stroke="#1f2937" strokeWidth="2" />

              {/* Glowing animated signal flows */}
              {activeFlowStep === 'DASHBOARD_TO_ORDER' && (
                <line x1="100" y1="160" x2="200" y2="160" stroke="#818cf8" strokeWidth="3" className="flow-line-active" />
              )}
              {activeFlowStep === 'ORDER_TO_PAYMENT' && (
                <line x1="250" y1="120" x2="250" y2="70" stroke="#60a5fa" strokeWidth="3" className="flow-line-active" />
              )}
              {activeFlowStep === 'ORDER_TO_INVENTORY' && (
                <line x1="250" y1="200" x2="250" y2="250" stroke="#34d399" strokeWidth="3" className="flow-line-active" />
              )}
              {activeFlowStep === 'ORDER_TO_KAFKA' && (
                <line x1="300" y1="160" x2="420" y2="160" stroke="#f59e0b" strokeWidth="3" className="flow-line-active" />
              )}
              {activeFlowStep === 'KAFKA_TO_NOTIFICATION' && (
                <line x1="520" y1="160" x2="620" y2="160" stroke="#f472b6" strokeWidth="3" className="flow-line-active" />
              )}

              {/* Service Node: Dashboard UI */}
              <g transform="translate(100, 160)">
                <circle r="40" fill="#1f2937" stroke="#374151" strokeWidth="2" />
                <circle r="36" fill="#111827" />
                <text y="-5" textAnchor="middle" fill="#818cf8" fontSize="10" fontWeight="bold">DASHBOARD</text>
                <text y="12" textAnchor="middle" fill="#9ca3af" fontSize="9">Client UI</text>
              </g>

              {/* Service Node: Order Service */}
              <g transform="translate(250, 160)" className={serviceStatus.order === 'online' ? 'node-active' : ''}>
                <circle r="40" fill="#1f2937" stroke={serviceStatus.order === 'online' ? '#10b981' : '#374151'} strokeWidth="2" />
                <circle r="36" fill="#111827" />
                <text y="-5" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">ORDER</text>
                <text y="12" textAnchor="middle" fill="#9ca3af" fontSize="9">Port 5001</text>
              </g>

              {/* External Node: Payment API */}
              <g transform="translate(250, 50)">
                <rect x="-50" y="-20" width="100" height="40" rx="8" fill="#111827" stroke="#60a5fa" strokeWidth="1" />
                <text textAnchor="middle" y="4" fill="#60a5fa" fontSize="9" fontWeight="bold">PAYMENT GATEWAY</text>
                <text textAnchor="middle" y="14" fill="#6b7280" fontSize="7">JSONPlaceholder</text>
              </g>

              {/* Service Node: Inventory Service */}
              <g transform="translate(250, 270)" className={serviceStatus.inventory === 'online' ? 'node-active' : ''}>
                <circle r="40" fill="#1f2937" stroke={serviceStatus.inventory === 'online' ? '#10b981' : '#374151'} strokeWidth="2" />
                <circle r="36" fill="#111827" />
                <text y="-5" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">INVENTORY</text>
                <text y="12" textAnchor="middle" fill="#9ca3af" fontSize="9">Port 5002</text>
              </g>

              {/* Infrastructure Node: Kafka Broker */}
              <g transform="translate(470, 160)" className={serviceStatus.kafka === 'online' ? 'node-active' : serviceStatus.kafka === 'mocked' ? 'node-active-warn' : ''}>
                <rect x="-50" y="-30" width="100" height="60" rx="8" fill="#111827" stroke={serviceStatus.kafka === 'online' ? '#10b981' : serviceStatus.kafka === 'mocked' ? '#f59e0b' : '#ef4444'} strokeWidth="2" />
                <text y="-8" textAnchor="middle" fill="#ffffff" fontSize="11" fontWeight="bold">KAFKA</text>
                <text y="10" textAnchor="middle" fill={serviceStatus.kafka === 'online' ? '#34d399' : serviceStatus.kafka === 'mocked' ? '#fbbf24' : '#f87171'} fontSize="9" fontWeight="600">
                  {serviceStatus.kafka === 'online' ? 'BROKER' : serviceStatus.kafka === 'mocked' ? 'MOCKED' : 'OFFLINE'}
                </text>
                <text y="20" textAnchor="middle" fill="#4b5563" fontSize="7">Topic: order-events</text>
              </g>

              {/* Service Node: Notification Service */}
              <g transform="translate(670, 160)" className={serviceStatus.notification === 'online' ? 'node-active' : ''}>
                <circle r="40" fill="#1f2937" stroke={serviceStatus.notification === 'online' ? '#10b981' : '#374151'} strokeWidth="2" />
                <circle r="36" fill="#111827" />
                <text y="-5" textAnchor="middle" fill="#ffffff" fontSize="10" fontWeight="bold">NOTIF</text>
                <text y="12" textAnchor="middle" fill="#9ca3af" fontSize="9">Port 5003</text>
              </g>
            </svg>
          </div>
        </div>

      </div>

      {/* Middle: Service Terminal Logs */}
      <section className="glass-panel" style={{ marginBottom: '32px' }}>
        <h2 style={{ fontSize: '1.25rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', marginBottom: '16px' }}>
          Console Log Aggregate
        </h2>
        <div className="terminal-view">
          {logs.map((log, i) => (
            <div key={i} className={`log-entry log-${log.type}`}>
              <span style={{ color: '#4b5563', marginRight: '8px' }}>[{log.timestamp}]</span>
              <span style={{ fontWeight: 600, color: 'white', marginRight: '6px' }}>[{log.service}]</span>
              <span>{log.text}</span>
            </div>
          ))}
          <div ref={logsEndRef} />
        </div>
      </section>

      {/* Bottom: Database States Viewers */}
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '24px' }}>
        
        {/* Order Registry */}
        <div className="glass-panel">
          <h3 style={{ fontSize: '1.1rem', marginBottom: '14px', color: '#818cf8', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
            Orders Database Registry
          </h3>
          <div style={{ maxHeight: '250px', overflowY: 'auto' }}>
            {orders.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No orders placed yet.</p>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ color: 'var(--text-secondary)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                    <th style={{ textAlign: 'left', padding: '6px 0' }}>Item</th>
                    <th style={{ textAlign: 'center', padding: '6px 0' }}>Qty</th>
                    <th style={{ textAlign: 'right', padding: '6px 0' }}>Price</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((ord, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                      <td style={{ padding: '8px 0', fontWeight: 500 }}>{ord.item}</td>
                      <td style={{ padding: '8px 0', textAlign: 'center' }}>{ord.quantity}</td>
                      <td style={{ padding: '8px 0', textAlign: 'right', color: '#10b981' }}>${ord.amount.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Inventory Stocks */}
        <div className="glass-panel">
          <h3 style={{ fontSize: '1.1rem', marginBottom: '14px', color: '#34d399', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
            Inventory Stock Balances
          </h3>
          <div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ color: 'var(--text-secondary)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                  <th style={{ textAlign: 'left', padding: '6px 0' }}>Product Name</th>
                  <th style={{ textAlign: 'right', padding: '6px 0' }}>Units Left</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(inventory).length === 0 ? (
                  <tr>
                    <td colSpan="2" style={{ padding: '10px 0', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                      Inventory Service offline.
                    </td>
                  </tr>
                ) : (
                  Object.entries(inventory).map(([item, qty], idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.02)' }}>
                      <td style={{ padding: '10px 0', fontWeight: 500 }}>{item}</td>
                      <td style={{ padding: '10px 0', textAlign: 'right', color: qty > 0 ? '#fbbf24' : '#ef4444', fontWeight: 'bold' }}>
                        {qty} units
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Notification Logs */}
        <div className="glass-panel">
          <h3 style={{ fontSize: '1.1rem', marginBottom: '14px', color: '#f472b6', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
            Notifications Dispatch Log
          </h3>
          <div style={{ maxHeight: '250px', overflowY: 'auto' }}>
            {notifications.length === 0 ? (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>No alerts dispatched yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {notifications.map((notif, idx) => (
                  <div key={idx} style={{
                    backgroundColor: '#111827',
                    border: '1px solid rgba(255,255,255,0.05)',
                    borderRadius: '8px',
                    padding: '8px',
                    fontSize: '0.75rem'
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                      <span>To: {notif.customerEmail}</span>
                      <span>{notif.timestamp.split(' ')[1]}</span>
                    </div>
                    <div style={{ fontWeight: 600, color: 'white' }}>
                      Sent Confirmation: {notif.quantity}x {notif.item} (${notif.price.toFixed(2)})
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </section>

    </div>
  );
}

export default App;
