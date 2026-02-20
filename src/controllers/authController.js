import pool from '../config/db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';

dotenv.config();

export const login = async (req, res) => {
  const { username, password } = req.body;

  try {
    // 1. Find the user
    const [users] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
    
    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const user = users[0];

    // 2. Verify password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    // 3. Determine storeOwnerId based on role hierarchy
    const storeOwnerId = user.admin_id ? user.admin_id : user.user_id;

    // 4. Generate JWT
    const token = jwt.sign(
      { 
        userId: user.user_id, 
        role: user.role,
        storeOwnerId: storeOwnerId
      }, 
      process.env.JWT_SECRET || 'pebble_pos_super_secret_dev_key_123', 
      { expiresIn: '12h' }
    );

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.user_id,
        name: `${user.first_name} ${user.last_name}`,
        role: user.role,
        storeOwnerId: storeOwnerId
      }
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error during login' });
  }
};

export const register = async (req, res) => {
  const { first_name, last_name, username, password } = req.body;
  try {
    // Check if username exists
    const [existing] = await pool.query('SELECT * FROM users WHERE username = ?', [username]);
    if (existing.length > 0) return res.status(400).json({ error: 'Username already exists' });
    
    // Hash password and save as Admin (Cashiers will be created via Staff Management)
    const hashedPassword = await bcrypt.hash(password, 10);
    await pool.query(
      'INSERT INTO users (first_name, last_name, username, password, role, admin_id) VALUES (?, ?, ?, ?, "admin", NULL)',
      [first_name, last_name, username, hashedPassword]
    );
    res.status(201).json({ message: 'Store Admin created successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

export const verifyPassword = async (req, res) => {
  const { password } = req.body;
  const userId = req.user.userId;
  try {
    const [users] = await pool.query('SELECT password FROM users WHERE user_id = ?', [userId]);
    if (users.length === 0) return res.status(401).json({ error: 'User not found' });
    
    const isMatch = await bcrypt.compare(password, users[0].password);
    if (isMatch) {
      res.json({ success: true });
    } else {
      res.status(401).json({ success: false, error: 'Incorrect password' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};