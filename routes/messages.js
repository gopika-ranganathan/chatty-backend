import express from 'express';
import Message from '../models/Message.js';
import { verifyToken } from '../middleware/auth.js';

const router = express.Router();

// Get recent chat users (conversations list)
router.get('/conversations', verifyToken, async (req, res) => {
  try {
    const userId = req.user.userId;

    const messages = await Message.find({
      $or: [{ senderId: userId }, { receiverId: userId }]
    })
      .sort({ createdAt: -1 })
      .populate('senderId', 'username displayName status lastSeen')
      .populate('receiverId', 'username displayName status lastSeen');

    // Extract unique companions and the latest message
    const conversationsMap = new Map();
    
    for (const msg of messages) {
      const otherUser = msg.senderId._id.toString() === userId ? msg.receiverId : msg.senderId;
      if (!otherUser) continue;

      const otherUserId = otherUser._id.toString();

      if (!conversationsMap.has(otherUserId)) {
        conversationsMap.set(otherUserId, {
          user: otherUser,
          lastMessage: msg
        });
      }
    }

    res.json(Array.from(conversationsMap.values()));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
});

// Get message history between two users
router.get('/history/:otherUserId', verifyToken, async (req, res) => {
  try {
    const { otherUserId } = req.params;
    const userId = req.user.userId;

    const messages = await Message.find({
      $or: [
        { senderId: userId, receiverId: otherUserId },
        { senderId: otherUserId, receiverId: userId }
      ]
    })
      .sort({ createdAt: 1 })
      .populate('senderId', 'username displayName')
      .populate('receiverId', 'username displayName');

    // Mark received messages as seen when history is fetched
    await Message.updateMany(
      { senderId: otherUserId, receiverId: userId, status: { $ne: 'seen' } },
      { $set: { status: 'seen' } }
    );

    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

export default router;
