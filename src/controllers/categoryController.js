import pool from '../config/db.js';

export const getCategories = async (req, res) => {
  try {
    // Both Admin and Cashier fetch categories belonging to the Store Owner
    const storeOwnerId = req.user.storeOwnerId; 
    const [rows] = await pool.query('SELECT * FROM categories WHERE user_id = ? ORDER BY name ASC', [storeOwnerId]);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};