import express from 'express';
import PromoCode from '../models/PromoCode.js';
import User from '../models/User.js';
import { protect } from '../middleware/auth.js';
import { adminGuard } from '../middleware/adminOnly.js';

import { addAdFreeHours } from '../lib/referral.js';

const router = express.Router();

// Admin: create promo code
router.post('/', adminGuard, async (req, res) => {
  try {
    const { code, credits, maxUses, expiresAt } = req.body;
    const normalizedCode = String(code || '').trim().toUpperCase();
    const creditAmount = Number(credits);
    const usageLimit = maxUses === '' || maxUses == null ? 1 : Number(maxUses);

    if (!normalizedCode || !Number.isInteger(creditAmount) || creditAmount < 1) {
      return res.status(400).json({ message: 'Enter a promo code and a positive whole-number credit amount' });
    }
    if (!Number.isInteger(usageLimit) || usageLimit < 1) {
      return res.status(400).json({ message: 'Max uses must be a positive whole number' });
    }

    const exists = await PromoCode.findOne({ code: normalizedCode });
    if (exists) {
      return res.status(400).json({ message: 'Promo code already exists' });
    }

    const promo = await PromoCode.create({
      code: normalizedCode,
      credits: creditAmount,
      maxUses: usageLimit,
      expiresAt: expiresAt || null,
      createdBy: req.user._id,
    });

    res.status(201).json({ ...promo.toObject(), message: 'Promo code created successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Admin: list all promo codes
router.get('/', adminGuard, async (req, res) => {
  try {
    const promos = await PromoCode.find().sort({ createdAt: -1 });
    res.json(promos);
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// Admin: deactivate / delete
router.delete('/:id', adminGuard, async (req, res) => {
  try {
    await PromoCode.findByIdAndDelete(req.params.id);
    res.json({ message: 'Promo code deleted' });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

// User: redeem promo code
router.post('/redeem', protect, async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ message: 'Enter a promo code' });

    const promo = await PromoCode.findOne({ code: code.toUpperCase().trim() });

    if (!promo || !promo.isActive) {
      return res.status(400).json({ message: 'Invalid or inactive promo code' });
    }

    if (promo.expiresAt && new Date() > promo.expiresAt) {
      return res.status(400).json({ message: 'Promo code has expired' });
    }

    if (promo.usedCount >= promo.maxUses) {
      return res.status(400).json({ message: 'Promo code usage limit reached' });
    }

    if (promo.usedBy.some((id) => id.toString() === req.user._id.toString())) {
      return res.status(400).json({ message: 'You already used this code' });
    }

    // Add credits
    const user = await User.findById(req.user._id);
    user.credits += promo.credits;
    await user.save();
    await addAdFreeHours(user._id, promo.credits);

    promo.usedCount += 1;
    promo.usedBy.push(req.user._id);
    await promo.save();

    res.json({
      message: `Success! ${promo.credits} credits added`,
      credits: user.credits,
      added: promo.credits,
    });
  } catch (error) {
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  }
});

export default router;
