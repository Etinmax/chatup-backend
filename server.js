
const express = require('express');
const { Server } = require('socket.io');
const http = require('http');
const app = express();

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
        methods: ["GET", "POST"],
        credentials: true
    }
});

// Track online users: { userId: socketId }
const onlineUsers = new Map();

io.on("connection", (socket) => {
    console.log(`✅ Socket connected: ${socket.id}`);
    
    // User registers with their database ID
    socket.on("user:register", (userId) => {
        onlineUsers.set(userId, socket.id);
        console.log(`👤 User registered: ${userId}`);
        
        // Broadcast updated online users list
        io.emit("users:online", Array.from(onlineUsers.keys()));
    });
    
    // Handle private messages
    socket.on("message:send", ({ senderId, receiverId, text, messageId }) => {
        const message = {
            id: messageId,
            text,
            senderId,
            receiverId,
            createdAt: new Date().toISOString(),
            isRead: false
        };
        
        console.log(`📩 Message from ${senderId} to ${receiverId}`);
        
        // Send to receiver if online
        const receiverSocketId = onlineUsers.get(receiverId);
        if (receiverSocketId) {
            io.to(receiverSocketId).emit("message:receive", message);
        }
        
        // Send confirmation back to sender
        socket.emit("message:sent", message);
    });
    
    // Handle typing indicators
    socket.on("typing:start", ({ senderId, receiverId }) => {
        const receiverSocketId = onlineUsers.get(receiverId);
        if (receiverSocketId) {
            io.to(receiverSocketId).emit("typing:user", { userId: senderId, isTyping: true });
        }
    });
    
    socket.on("typing:stop", ({ senderId, receiverId }) => {
        const receiverSocketId = onlineUsers.get(receiverId);
        if (receiverSocketId) {
            io.to(receiverSocketId).emit("typing:user", { userId: senderId, isTyping: false });
        }
    });
    
    // Handle message read receipts
    socket.on("message:read", ({ messageIds, userId }) => {
        // Notify the sender that messages were read
        messageIds.forEach(msgId => {
            io.emit("message:read:confirm", { messageId: msgId, readBy: userId });
        });
    });
    
    socket.on("disconnect", () => {
        // Remove user from online users
        for (const [userId, socketId] of onlineUsers.entries()) {
            if (socketId === socket.id) {
                onlineUsers.delete(userId);
                console.log(`❌ User disconnected: ${userId}`);
                
                // Broadcast updated online users list
                io.emit("users:online", Array.from(onlineUsers.keys()));
                break;
            }
        }
    });
});

app.get("/", (req, res) => {
    res.json({ 
        status: "running",
        message: "Chat server is running! 🚀",
        onlineUsers: onlineUsers.size
    });
});

app.get("/health", (req, res) => {
    res.json({ 
        status: "healthy",
        onlineUsers: onlineUsers.size,
        timestamp: new Date().toISOString()
    });
});

const PORT = process.env.PORT || 3002;
const HOST = process.env.HOST || '0.0.0.0';

server.listen(PORT, HOST, () => {
    console.log("========================================");
    console.log(`🚀 Socket.IO Server running on port ${PORT}`);
    console.log("========================================");
    console.log("📱 Local access:");
    console.log(`   http://localhost:${PORT}`);
    console.log("");
    console.log("🌐 Network access:");
    console.log(`   http://YOUR_IP_ADDRESS:${PORT}`);
    console.log("========================================");
});
