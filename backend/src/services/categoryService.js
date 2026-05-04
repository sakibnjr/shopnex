const { z } = require('zod');
const { query, pool } = require('../db/query');
const { toSlug } = require('../utils/slug');

const attributeSchema = z.object({
  name: z.string().min(2),
  fieldType: z.enum(['text', 'number', 'boolean', 'date', 'select']).default('text'),
  isRequired: z.boolean().default(false),
  options: z.array(z.string()).default([]),
});

const createCategorySchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  attributes: z.array(attributeSchema).default([]),
});

const updateCategorySchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  attributes: z.array(attributeSchema).optional(),
});

const formatError = (error) => ({
  status: 400,
  message: 'Validation failed',
  details: error.issues,
});

async function createCategory(payload) {
  const parsed = createCategorySchema.safeParse(payload);
  if (!parsed.success) {
    throw formatError(parsed.error);
  }

  const { name, description, attributes } = parsed.data;
  const slug = toSlug(name);

  const client = await pool.connect();
  await client.query('BEGIN');
  try {
    const insertCategoryResult = await client.query(
      `INSERT INTO categories (name, slug, description)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [name, slug, description || null]
    );

    const category = insertCategoryResult.rows[0];

    if (attributes.length) {
      const values = [];
      const placeholders = attributes
        .map((attribute, index) => {
          const base = index * 5;
          values.push(
            category.id,
            attribute.name,
            attribute.fieldType,
            attribute.isRequired,
            JSON.stringify(attribute.options)
          );
          return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
        })
        .join(', ');

      await client.query(
        `INSERT INTO category_attributes
         (category_id, name, field_type, is_required, options)
         VALUES ${placeholders}`,
        values
      );
    }

    await client.query('COMMIT');

    return getCategoryById(category.id);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw { status: 409, message: 'Category name or slug already exists' };
    }
    throw error;
  } finally {
    client.release();
  }
}

async function listCategories() {
  const result = await query(
    `SELECT c.*, 
            COALESCE(
              json_agg(
                json_build_object(
                  'id', a.id,
                  'name', a.name,
                  'fieldType', a.field_type,
                  'isRequired', a.is_required,
                  'options', a.options
                )
              ) FILTER (WHERE a.id IS NOT NULL),
              '[]'::json
            ) AS attributes
     FROM categories c
     LEFT JOIN category_attributes a ON a.category_id = c.id
     GROUP BY c.id
     ORDER BY c.created_at DESC`
  );

  return result.rows;
}

async function getCategoryById(id) {
  const result = await query(
    `SELECT c.*, 
            COALESCE(
              json_agg(
                json_build_object(
                  'id', a.id,
                  'name', a.name,
                  'fieldType', a.field_type,
                  'isRequired', a.is_required,
                  'options', a.options
                )
              ) FILTER (WHERE a.id IS NOT NULL),
              '[]'::json
            ) AS attributes
     FROM categories c
     LEFT JOIN category_attributes a ON a.category_id = c.id
     WHERE c.id = $1
     GROUP BY c.id`,
    [id]
  );

  if (!result.rows.length) {
    throw { status: 404, message: 'Category not found' };
  }

  return result.rows[0];
}

async function updateCategory(id, payload) {
  const parsed = updateCategorySchema.safeParse(payload);
  if (!parsed.success) {
    throw formatError(parsed.error);
  }

  const existing = await getCategoryById(id);
  const nextName = parsed.data.name || existing.name;
  const nextSlug = toSlug(nextName);

  await query(
    `UPDATE categories
     SET name = $1,
         slug = $2,
         description = $3,
         is_active = COALESCE($4, is_active),
         updated_at = NOW()
     WHERE id = $5`,
    [
      nextName,
      nextSlug,
      parsed.data.description !== undefined ? parsed.data.description : existing.description,
      parsed.data.isActive,
      id,
    ]
  );

  if (parsed.data.attributes) {
    await query('DELETE FROM category_attributes WHERE category_id = $1', [id]);

    if (parsed.data.attributes.length) {
      const values = [];
      const placeholders = parsed.data.attributes
        .map((attribute, index) => {
          const base = index * 5;
          values.push(id, attribute.name, attribute.fieldType, attribute.isRequired, JSON.stringify(attribute.options));
          return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5})`;
        })
        .join(', ');

      await query(
        `INSERT INTO category_attributes
         (category_id, name, field_type, is_required, options)
         VALUES ${placeholders}`,
        values
      );
    }
  }

  return getCategoryById(id);
}

async function deleteCategory(id) {
  const result = await query('DELETE FROM categories WHERE id = $1 RETURNING id', [id]);
  if (!result.rows.length) {
    throw { status: 404, message: 'Category not found' };
  }
}

module.exports = {
  createCategory,
  listCategories,
  getCategoryById,
  updateCategory,
  deleteCategory,
};
