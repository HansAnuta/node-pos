import pool from '../config/db.js';
import fs from 'fs/promises';
import path from 'path';

// --- 1. GET ALL PRODUCTS ---
export const getProducts = async (req, res) => {
  try {
    const storeOwnerId = req.user.storeOwnerId; // Fetch using Store Owner ID

    const [products] = await pool.query(`
      SELECT p.*, c.name as category_name 
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.category_id
      WHERE p.user_id = ?
      ORDER BY p.name ASC
    `, [storeOwnerId]);

    const [variants] = await pool.query(`
      SELECT pv.* FROM product_variants pv
      JOIN products p ON pv.product_id = p.product_id
      WHERE p.user_id = ?
    `, [storeOwnerId]);

    const productsWithVariants = products.map(product => {
      if (product.has_variants === 1) {
        product.variants = variants.filter(v => v.product_id === product.product_id);
      } else {
        product.variants = [];
      }
      return product;
    });

    res.json(productsWithVariants);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch products' });
  }
};

async function getOrCreateCategory(connection, categoryName, storeOwnerId) {
  const [cats] = await connection.query('SELECT category_id FROM categories WHERE name = ? AND user_id = ?', [categoryName, storeOwnerId]);
  if (cats.length > 0) return cats[0].category_id;
  
  const [result] = await connection.query('INSERT INTO categories (user_id, name) VALUES (?, ?)', [storeOwnerId, categoryName]);
  return result.insertId;
}

// --- 2. ADD PRODUCT (Admin Only) ---
export const createProduct = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const storeOwnerId = req.user.storeOwnerId; 
    const { name, category_name, product_code, price } = req.body;
    
    let variants = [];
    if (req.body.variants) {
      variants = JSON.parse(req.body.variants);
    }
    const hasVariants = variants.length > 0 ? 1 : 0;
    const finalPrice = hasVariants ? 0 : (price || 0);

    const imagePath = req.file ? `uploads/${req.file.filename}` : null;
    const categoryId = await getOrCreateCategory(connection, category_name, storeOwnerId);

    const [prodResult] = await connection.query(`
      INSERT INTO products (user_id, category_id, name, product_code, price, has_variants, image)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [storeOwnerId, categoryId, name, product_code || null, finalPrice, hasVariants, imagePath]);

    const productId = prodResult.insertId;

    if (hasVariants) {
      const variantData = variants.map(v => [productId, v.name, v.price]);
      await connection.query('INSERT INTO product_variants (product_id, variant_name, price) VALUES ?', [variantData]);
    }

    await connection.commit();
    res.json({ message: "Product created successfully", product_id: productId });
  } catch (error) {
    await connection.rollback();
    console.error(error);
    res.status(500).json({ error: error.message });
  } finally {
    connection.release();
  }
};

// --- 3. UPDATE PRODUCT (Admin Only) ---
export const updateProduct = async (req, res) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const storeOwnerId = req.user.storeOwnerId;
    const productId = req.params.id;
    const { name, category_name, product_code, price } = req.body;

    const [existing] = await connection.query('SELECT image FROM products WHERE product_id = ? AND user_id = ?', [productId, storeOwnerId]);
    if (existing.length === 0) return res.status(403).json({ error: "Unauthorized or product not found" });

    let variants = [];
    if (req.body.variants) variants = JSON.parse(req.body.variants);
    const hasVariants = variants.length > 0 ? 1 : 0;
    const finalPrice = hasVariants ? 0 : (price || 0);
    const categoryId = await getOrCreateCategory(connection, category_name, storeOwnerId);

    let imagePath = existing[0].image;
    if (req.file) {
      imagePath = `uploads/${req.file.filename}`;
      if (existing[0].image) {
        const oldFile = path.join(process.cwd(), 'public', existing[0].image);
        await fs.unlink(oldFile).catch(() => console.log("Old image missing, skipping delete"));
      }
    }

    await connection.query(`
      UPDATE products 
      SET category_id = ?, name = ?, product_code = ?, price = ?, has_variants = ?, image = ?
      WHERE product_id = ? AND user_id = ?
    `, [categoryId, name, product_code || null, finalPrice, hasVariants, imagePath, productId, storeOwnerId]);

    await connection.query('DELETE FROM product_variants WHERE product_id = ?', [productId]);
    if (hasVariants) {
      const variantData = variants.map(v => [productId, v.name, v.price]);
      await connection.query('INSERT INTO product_variants (product_id, variant_name, price) VALUES ?', [variantData]);
    }

    await connection.commit();
    res.json({ message: "Product updated successfully" });
  } catch (error) {
    await connection.rollback();
    res.status(500).json({ error: error.message });
  } finally {
    connection.release();
  }
};

// --- 4. DELETE PRODUCT (Admin Only) ---
export const deleteProduct = async (req, res) => {
  try {
    const storeOwnerId = req.user.storeOwnerId;
    const productId = req.params.id;

    const [existing] = await pool.query('SELECT image FROM products WHERE product_id = ? AND user_id = ?', [productId, storeOwnerId]);
    
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Product not found' });
    }

    if (existing[0].image) {
      const oldFile = path.join(process.cwd(), 'public', existing[0].image);
      await fs.unlink(oldFile).catch(() => console.log("File already missing"));
    }

    await pool.query('DELETE FROM products WHERE product_id = ? AND user_id = ?', [productId, storeOwnerId]);
    res.json({ message: 'Product deleted successfully' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to delete product' });
  }
};