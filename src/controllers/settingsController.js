import pool from '../config/db.js';

export const getSettings = async (req, res) => {
  try {
    const storeOwnerId = req.user.storeOwnerId;
    const [rows] = await pool.query('SELECT * FROM user_settings WHERE user_id = ?', [storeOwnerId]);
    
    if (rows.length > 0) {
      res.json(rows[0]);
    } else {
      res.json({ vat_rate: 12, store_name: 'SimplePOS', store_address: 'Philippines' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const saveSettings = async (req, res) => {
  try {
    const { store_name, store_address, vat_rate } = req.body;
    const storeOwnerId = req.user.storeOwnerId; // Admins save under their ID
    
    const [existing] = await pool.query('SELECT * FROM user_settings WHERE user_id = ?', [storeOwnerId]);
    
    if (existing.length > 0) {
      await pool.query(
        'UPDATE user_settings SET store_name = ?, store_address = ?, vat_rate = ? WHERE user_id = ?',
        [store_name, store_address, vat_rate, storeOwnerId]
      );
    } else {
      await pool.query(
        'INSERT INTO user_settings (user_id, store_name, store_address, vat_rate) VALUES (?, ?, ?, ?)',
        [storeOwnerId, store_name, store_address, vat_rate]
      );
    }
    res.json({ message: 'Settings saved successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};