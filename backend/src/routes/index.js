const express = require('express');
const categoryRoutes = require('./categoryRoutes');
const productRoutes = require('./productRoutes');

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'shopnex-backend',
    timestamp: new Date().toISOString(),
  });
});

router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);

module.exports = router;
