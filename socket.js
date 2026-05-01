import User from './models/User.js';
import Message from './models/Message.js';

export default function setupSocket(io, activeUsers) {
  io.on('connection', (socket) => {
    console.log(`User connected socket: ${socket.id}`);

    // User joins and sets themselves active
    socket.on('user_join', async (userId) => {
      activeUsers.set(userId, socket.id);
      
      // Update UI for others
      try {
        await User.findByIdAndUpdate(userId, { status: 'online' });
        io.emit('user_status_change', { userId, status: 'online' });
      } catch (err) {
        console.error('Error updating user status:', err);
      }
    });

    // Handle sending message
    socket.on('send_message', async (data) => {
      // data: { senderId, receiverId, content }
      try {
        const newMessage = new Message({
          senderId: data.senderId,
          receiverId: data.receiverId,
          content: data.content,
          status: 'sent'
        });
        await newMessage.save();

        const receiverSocketId = activeUsers.get(data.receiverId);
        
        // Populate receiver output with minimal sender details if needed, or just send minimal
        const populatedMessage = await newMessage.populate('senderId', 'username displayName');

        if (receiverSocketId) {
          // Delivered if user is online
          populatedMessage.status = 'delivered';
          await populatedMessage.save();
          io.to(receiverSocketId).emit('receive_message', populatedMessage);
        }
        
        // Acknowledge back to sender
        socket.emit('message_sent', populatedMessage);

      } catch (err) {
        console.error('Message error:', err);
      }
    });

    // Handle typing events
    socket.on('typing', ({ senderId, receiverId }) => {
      const receiverSocketId = activeUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('user_typing', { senderId });
      }
    });
    
    socket.on('stop_typing', ({ senderId, receiverId }) => {
      const receiverSocketId = activeUsers.get(receiverId);
      if (receiverSocketId) {
        io.to(receiverSocketId).emit('user_stop_typing', { senderId });
      }
    });

    // Handle message read
    socket.on('mark_read', async ({ messageId, senderId }) => {
      try {
        await Message.findByIdAndUpdate(messageId, { status: 'seen' });
        const senderSocketId = activeUsers.get(senderId);
        if (senderSocketId) {
          io.to(senderSocketId).emit('message_seen', { messageId });
        }
      } catch (err) {
        console.error('Read receipt error:', err);
      }
    });

    socket.on('disconnect', async () => {
      console.log(`Socket disconnected: ${socket.id}`);
      // Find userId given socket.id
      let disconnectedUserId = null;
      for (let [userId, sId] of activeUsers.entries()) {
        if (sId === socket.id) {
          disconnectedUserId = userId;
          activeUsers.delete(userId);
          break;
        }
      }
      
      if (disconnectedUserId) {
        try {
          await User.findByIdAndUpdate(disconnectedUserId, { status: 'offline', lastSeen: new Date() });
          io.emit('user_status_change', { userId: disconnectedUserId, status: 'offline' });
        } catch (err) {
          console.error(err);
        }
      }
    });
  });
}
