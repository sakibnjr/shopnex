const slugify = require('slugify');

const toSlug = (value) =>
  slugify(String(value || ''), {
    lower: true,
    strict: true,
    trim: true,
  });

module.exports = {
  toSlug,
};
