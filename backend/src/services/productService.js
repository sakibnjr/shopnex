const { z } = require('zod');
const { query } = require('../db/query');
const { toSlug } = require('../utils/slug');

const createProductSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().min(2),
  description: z.string().optional(),
  price: z.number().nonnegative(),
  currency: z.string().default('USD'),
  stock: z.number().int().nonnegative().default(0),
  imageUrl: z.string().url().optional(),
  attributes: z.record(z.string(), z.any()).default({}),
  isActive: z.boolean().default(true),
});

const updateProductSchema = createProductSchema.partial();

const formatError = (error) => ({
  status: 400,
  message: 'Validation failed',
  details: error.issues,
});

async function getCategoryAttributes(categoryId) {
  const result = await query(
    `SELECT name, field_type, is_required, options
     FROM category_attributes
     WHERE category_id = $1`,
    [categoryId]
  );

  return result.rows;
}

function validateDynamicAttributes(attributes, categoryAttributes) {
  const errors = [];

  for (const definition of categoryAttributes) {
    const value = attributes[definition.name];

    if (definition.is_required && (value === undefined || value === null || value === '')) {
      errors.push(`${definition.name} is required`);
      continue;
    }

    if (value === undefined || value === null) {
      continue;
    }

    switch (definition.field_type) {
      case 'number':
        if (typeof value !== 'number') errors.push(`${definition.name} must be a number`);
        break;
      case 'boolean':
        if (typeof value !== 'boolean') errors.push(`${definition.name} must be a boolean`);
        break;
      case 'date':
        if (Number.isNaN(Date.parse(String(value)))) errors.push(`${definition.name} must be a date`);
        break;
      case 'select':
        if (!Array.isArray(definition.options) || !definition.options.includes(value)) {
          errors.push(`${definition.name} must be one of ${JSON.stringify(definition.options || [])}`);
        }
        break;
      default:
        if (typeof value !== 'string') errors.push(`${definition.name} must be a string`);
    }
  }

  return errors;
}

async function createProduct(payload) {
  const parsed = createProductSchema.safeParse(payload);
  if (!parsed.success) throw formatError(parsed.error);

  const data = parsed.data;
  const categoryExists = await query('SELECT id FROM categories WHERE id = $1', [data.categoryId]);

  if (!categoryExists.rows.length) {
    throw { status: 404, message: 'Category not found' };
  }

  const categoryAttributes = await getCategoryAttributes(data.categoryId);
  const dynamicErrors = validateDynamicAttributes(data.attributes, categoryAttributes);

  if (dynamicErrors.length) {
    throw { status: 400, message: 'Invalid dynamic attributes', details: dynamicErrors };
  }

  const result = await query(
    `INSERT INTO products
      (category_id, name, slug, description, price, currency, stock, image_url, attributes, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
     RETURNING *`,
    [
      data.categoryId,
      data.name,
      toSlug(data.name),
      data.description || null,
      data.price,
      data.currency,
      data.stock,
      data.imageUrl || null,
      JSON.stringify(data.attributes),
      data.isActive,
    ]
  );

  return result.rows[0];
}

async function listProducts() {
  const result = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p
     INNER JOIN categories c ON c.id = p.category_id
     ORDER BY p.created_at DESC`
  );

  return result.rows;
}

async function getProductById(id) {
  const result = await query(
    `SELECT p.*, c.name AS category_name, c.slug AS category_slug
     FROM products p
     INNER JOIN categories c ON c.id = p.category_id
     WHERE p.id = $1`,
    [id]
  );

  if (!result.rows.length) {
    throw { status: 404, message: 'Product not found' };
  }

  return result.rows[0];
}

async function updateProduct(id, payload) {
  const parsed = updateProductSchema.safeParse(payload);
  if (!parsed.success) throw formatError(parsed.error);

  const existing = await getProductById(id);
  const merged = {
    categoryId: parsed.data.categoryId || existing.category_id,
    name: parsed.data.name || existing.name,
    description: parsed.data.description !== undefined ? parsed.data.description : existing.description,
    price: parsed.data.price !== undefined ? parsed.data.price : Number(existing.price),
    currency: parsed.data.currency || existing.currency,
    stock: parsed.data.stock !== undefined ? parsed.data.stock : existing.stock,
    imageUrl: parsed.data.imageUrl !== undefined ? parsed.data.imageUrl : existing.image_url,
    attributes: parsed.data.attributes || existing.attributes,
    isActive: parsed.data.isActive !== undefined ? parsed.data.isActive : existing.is_active,
  };

  const categoryAttributes = await getCategoryAttributes(merged.categoryId);
  const dynamicErrors = validateDynamicAttributes(merged.attributes, categoryAttributes);

  if (dynamicErrors.length) {
    throw { status: 400, message: 'Invalid dynamic attributes', details: dynamicErrors };
  }

  const result = await query(
    `UPDATE products
     SET category_id = $1,
         name = $2,
         slug = $3,
         description = $4,
         price = $5,
         currency = $6,
         stock = $7,
         image_url = $8,
         attributes = $9::jsonb,
         is_active = $10,
         updated_at = NOW()
     WHERE id = $11
     RETURNING *`,
    [
      merged.categoryId,
      merged.name,
      toSlug(merged.name),
      merged.description,
      merged.price,
      merged.currency,
      merged.stock,
      merged.imageUrl,
      JSON.stringify(merged.attributes),
      merged.isActive,
      id,
    ]
  );

  return result.rows[0];
}

async function deleteProduct(id) {
  const result = await query('DELETE FROM products WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) throw { status: 404, message: 'Product not found' };
}

module.exports = {
  createProduct,
  listProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
