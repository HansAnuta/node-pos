import pool from '../config/db.js';
import bcrypt from 'bcryptjs';

// --- 1. GET ALL CASHIERS ---
export const getStaff = async (req, res) => {
  try {
    const adminId = req.user.userId; 
    
    // Fetch only cashiers that specifically belong to this Admin
    const [staff] = await pool.query(
      'SELECT user_id, first_name, last_name, username, created_at FROM users WHERE admin_id = ? AND role = "cashier" ORDER BY created_at DESC', 
      [adminId]
    );
    
    res.json(staff);
  } catch (error) {
    console.error("Get Staff Error:", error);
    res.status(500).json({ error: 'Failed to fetch staff members' });
  }
};

// --- 2. CREATE A CASHIER ---
export const createStaff = async (req, res) => {
  const { first_name, last_name, username, password } = req.body;
  const adminId = req.user.userId; 

  // STRICT FAILSAFE: Ensure the token contains a valid Admin ID
  if (!adminId) {
    return res.status(401).json({ error: 'Session invalid. Please click Log Out and log back in.' });
  }

  try {
    // Check if the username is already taken
    const [existing] = await pool.query('SELECT user_id FROM users WHERE username = ?', [username]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Username already exists' });
    }

    // Hash the cashier's password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Insert the new cashier, strictly locking them to the Admin's ID
    const [result] = await pool.query(
      'INSERT INTO users (first_name, last_name, username, password, role, admin_id) VALUES (?, ?, ?, ?, "cashier", ?)',
      [first_name, last_name, username, hashedPassword, adminId]
    );

    res.status(201).json({ 
      message: 'Cashier created successfully', 
      user_id: result.insertId 
    });
  } catch (error) {
    console.error("Create Staff Error:", error);
    res.status(500).json({ error: 'Failed to create staff member' });
  }
};

// --- 3. DELETE A CASHIER ---
export const deleteStaff = async (req, res) => {
  const staffId = req.params.id;
  const adminId = req.user.userId;

  try {
    // Ensure the admin can only delete their OWN staff
    const [result] = await pool.query(
      'DELETE FROM users WHERE user_id = ? AND admin_id = ? AND role = "cashier"',
      [staffId, adminId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Staff member not found or permission denied' });
    }

    res.json({ message: 'Cashier deleted successfully' });
  } catch (error) {
    console.error("Delete Staff Error:", error);
    res.status(500).json({ error: 'Failed to delete staff member' });
  }
};