import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';

dotenv.config();

// Middleware to verify if the user is logged in
export const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Not authorized, no token provided' });
  }

  const token = authHeader.split(' ')[1];

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'pebble_pos_super_secret_dev_key_123');
    
    // Attach the decoded user data (userId, role, storeOwnerId) to the request
    req.user = decoded;
    
    next(); 
  } catch (error) {
    res.status(401).json({ error: 'Not authorized, token failed' });
  }
};

// Middleware to restrict access to Admins only
export const requireAdmin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ error: 'Access denied. Admin privileges required.' });
  }
};