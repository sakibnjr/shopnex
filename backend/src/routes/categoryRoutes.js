const express = require('express');
const categoryController = require('../controllers/categoryController');

const router = express.Router();

router.post('/', categoryController.create);
router.get('/', categoryController.list);
router.get('/:id', categoryController.getById);
router.patch('/:id', categoryController.update);
router.delete('/:id', categoryController.remove);

module.exports = router;
