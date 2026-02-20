import pool from '../config/db.js';

export const createOrder = async (req, res) => {
  const userId = req.user.userId; // The actual person checking out
  const storeOwnerId = req.user.storeOwnerId; // Admin ID for store-wide counting
  const data = req.body;

  if (!data.items || data.items.length === 0) return res.status(400).json({ message: "Cart is empty" });

  const isExempt = (data.discount_type === 'Senior' || data.discount_type === 'PWD');
  const custName = data.customer_name || null;
  const custIdType = data.customer_id_type || null;
  const custIdNum = data.customer_id_number || null;

  if (isExempt && (!custName || !custIdNum)) {
    return res.status(400).json({ error: "Customer Name and ID Number are required for Senior/PWD discounts." });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    let rawSubtotal = 0;
    data.items.forEach(item => { rawSubtotal += (parseFloat(item.price) * parseInt(item.qty)); });

    const vatRate = 12;
    let finalVatAmount = 0;
    let finalDiscountAmount = 0;
    let finalSubtotal = rawSubtotal;
    let totalAmount = 0;

    if (isExempt) {
      const vatExemptSales = rawSubtotal / (1 + (vatRate / 100));
      finalVatAmount = 0;
      const calculatedDiscount = vatExemptSales * 0.20;
      finalDiscountAmount = (calculatedDiscount > 50) ? 50.00 : calculatedDiscount;
      totalAmount = vatExemptSales - finalDiscountAmount;
    } else {
      const netSales = rawSubtotal / (1 + (vatRate / 100));
      finalVatAmount = rawSubtotal - netSales;
      finalDiscountAmount = 0;
      totalAmount = rawSubtotal;
    }

    // Sequence counted based on all users under the store owner
    const [countResult] = await connection.query(
      `SELECT COUNT(*) as dailyCount FROM orders 
       WHERE DATE(created_at) = CURDATE() 
       AND (user_id = ? OR user_id IN (SELECT user_id FROM users WHERE admin_id = ?))`,
      [storeOwnerId, storeOwnerId]
    );
    const sequence = countResult[0].dailyCount + 1;
    
    const today = new Date();
    const dateStr = today.toISOString().slice(0, 10).replace(/-/g, '');
    const transactionNumber = `TRX-${dateStr}-${String(sequence).padStart(4, '0')}`;

    const sqlOrder = `
      INSERT INTO orders (
        user_id, transaction_number, reference_number, service_type_id,
        customer_name, customer_id_type, customer_id_number,
        total_amount, subtotal, vat_amount, discount_amount, discount_type,
        payment_method, amount_tendered, change_amount
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const [orderResult] = await connection.query(sqlOrder, [
      userId, // Records the exact cashier who processed this
      transactionNumber, data.reference_number || null, data.service_type_id || 1,
      custName, custIdType, custIdNum,
      totalAmount, finalSubtotal, finalVatAmount, finalDiscountAmount, data.discount_type || null,
      data.payment_method, data.amount_tendered, data.change_amount
    ]);

    const orderId = orderResult.insertId;

    const sqlItem = `INSERT INTO order_items (order_id, product_id, product_name, variant_id, variant_name, quantity, price_at_sale) VALUES ?`;
    const itemsData = data.items.map(item => [
      orderId, item.product_id, item.name, item.variant_id || null, item.variant_name || null, item.qty, item.price
    ]);

    await connection.query(sqlItem, [itemsData]);
    await connection.commit();
    
    res.json({ message: "Order saved", order_id: orderId, transaction_number: transactionNumber });

  } catch (error) {
    await connection.rollback();
    console.error("Order Save Error:", error);
    res.status(500).json({ error: error.message || "An error occurred while saving the order" });
  } finally {
    connection.release();
  }
};

export const getOrders = async (req, res) => {
  try {
    const userId = req.user.userId;
    const storeOwnerId = req.user.storeOwnerId;
    const role = req.user.role;

    let orderQuery = "";
    let queryParams = [];

    if (role === 'admin') {
      // Admin sees store-wide sales (self + cashiers)
      orderQuery = `
        SELECT o.*, st.service_name as service_type, u.first_name as cashier_name
        FROM orders o
        LEFT JOIN service_types st ON o.service_type_id = st.service_id
        LEFT JOIN users u ON o.user_id = u.user_id
        WHERE o.user_id = ? OR o.user_id IN (SELECT user_id FROM users WHERE admin_id = ?)
        ORDER BY o.created_at DESC
      `;
      queryParams = [storeOwnerId, storeOwnerId];
    } else {
      // Cashier strictly sees their own sales
      orderQuery = `
        SELECT o.*, st.service_name as service_type, u.first_name as cashier_name
        FROM orders o
        LEFT JOIN service_types st ON o.service_type_id = st.service_id
        LEFT JOIN users u ON o.user_id = u.user_id
        WHERE o.user_id = ?
        ORDER BY o.created_at DESC
      `;
      queryParams = [userId];
    }

    const [orders] = await pool.query(orderQuery, queryParams);

    if (orders.length === 0) return res.json([]);

    const orderIds = orders.map(o => o.order_id);
    const [items] = await pool.query(`SELECT oi.* FROM order_items oi WHERE oi.order_id IN (?)`, [orderIds]);

    const ordersWithItems = orders.map(order => {
      order.items = items.filter(item => item.order_id === order.order_id).map(i => ({
        name: i.product_name,
        variant: i.variant_name,
        price: i.price_at_sale,
        qty: i.quantity,
        total: i.price_at_sale * i.quantity
      }));
      return order;
    });

    res.json(ordersWithItems);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};