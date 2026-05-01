import express from 'express';
import User from '../models/User.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();

// Search users by username (or partially)
router.get('/search', verifyToken, async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) {
      return res.json([]);
    }
    // Search mostly for username matching loosely, excluding self
    const users = await User.find({
      username: { $regex: q, $options: 'i' },
      _id: { $ne: req.user.userId }
    }).select('-password');
    
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Search failed' });
  }
});

// Get user profile
router.get('/profile', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Get specific user by ID
router.get('/:id', verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Update profile (display name, bio, and optionally username with validation)
router.put('/profile', verifyToken, async (req, res) => {
  try {
    const { displayName, bio, username } = req.body;
    
    if (username) {
      const existing = await User.findOne({ username, _id: { $ne: req.user.userId } });
      if (existing) {
        return res.status(400).json({ error: 'Username already taken' });
      }
    }

    const updated = await User.findByIdAndUpdate(
      req.user.userId,
      {
        ...(displayName && { displayName }),
        ...(bio !== undefined && { bio }),
        ...(username && { username })
      },
      { new: true }
    ).select('-password');

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: 'Profile update failed' });
  }
});

export default router;
