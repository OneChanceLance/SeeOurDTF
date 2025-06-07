const express = require('express');
const router = express.Router();
const Order = require('../models/Order');

router.post('/', async (req, res) => {
  try {
    const { images, totalCost } = req.body;
    const newOrder = new Order({
      customerId: req.user.id,
      images,
      totalCost
    });
    await newOrder.save();
    res.status(201).json({ message: 'Order placed!', order: newOrder });
  } catch (err) {
    res.status(500).json({ message: 'Failed to create order' });
  }
});


module.exports = router;