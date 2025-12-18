require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken'); 

// Initialize Express for API routes and HTTP server creation
const app = express();
app.use(cors()); // Allow Cross-Origin requests from the Frontend (Port 3000)
app.use(express.json()); // Middleware to parse JSON bodies in requests

const JWT_SECRET = process.env.JWT_SECRET || "supersecretkey123";

// --- Database Connection ---
// Connects to MongoDB using the URI from environment variables
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log('✅ MongoDB Connected Successfully'))
    .catch(err => console.log('❌ MongoDB Connection Error:', err));

// --- Schema Definition ---
// Defines the structure of the 'Question' document for data validation
const questionSchema = new mongoose.Schema({
    text: { type: String, required: true },
    votes: { type: Number, default: 0 },
    status: { type: String, default: 'pending' }, 
    timestamp: { type: Date, default: Date.now }
});

const Question = mongoose.model('Question', questionSchema);

// --- Socket.io Setup ---
// Wraps the Express app in an HTTP server to attach Socket.io
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "http://localhost:3000",
        methods: ["GET", "POST"]
    }
});

// --- Authentication Middleware ---
// This middleware runs before every socket connection to verify identity.
io.use((socket, next) => {
    const token = socket.handshake.auth.token; // Extract token sent from client

    if (token) {
        // Verify the JWT signature to ensure it's valid and not expired
        jwt.verify(token, JWT_SECRET, (err, decoded) => {
            if (!err) {
                // Attach user data to the socket object for future reference
                socket.user = decoded; 
                console.log(`🔑 Moderator connected: ${socket.id}`);
            }
        });
    }
    next(); // Allow the connection to proceed (Guests connect without socket.user)
});

// --- API Routes ---

// Login Endpoint: Verifies password and issues a signed JWT token
app.post('/api/login', (req, res) => {
    const { password } = req.body;
    if (password === 'admin123') {
        // Token expires in 2 hours for security
        const token = jwt.sign({ role: 'moderator' }, JWT_SECRET, { expiresIn: '2h' });
        return res.json({ success: true, token });
    }
    res.status(401).json({ success: false, message: "Invalid Password" });
});

// Fetch all questions sorted by votes (highest first)
app.get('/api/questions', async (req, res) => {
    try {
        const questions = await Question.find().sort({ votes: -1 });
        res.json(questions);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create new question and broadcast to all clients immediately
app.post('/api/questions', async (req, res) => {
    try {
        const newQuestion = new Question({ text: req.body.text });
        await newQuestion.save();
        // Emit 'new-question' event so clients update without refreshing
        io.emit('new-question', newQuestion); 
        res.status(201).json(newQuestion);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// --- Real-Time Event Handlers ---
io.on('connection', (socket) => {
    const role = socket.user ? 'Moderator' : 'Guest';
    console.log(`User Connected: ${socket.id} [${role}]`);

    // Handle Upvoting
    socket.on('upvote-question', async (questionId) => {
        try {
            // Atomic update to increment vote count safely
            const updatedQuestion = await Question.findByIdAndUpdate(
                questionId, 
                { $inc: { votes: 1 } }, 
                { new: true }
            );
            io.emit('vote-update', updatedQuestion);
        } catch (err) {
            console.error("Error upvoting:", err);
        }
    });

    // --- Protected Administrative Events ---
    // These events require the socket to have a valid 'user' object attached

    socket.on('mark-answering', async (id) => {
        if (!socket.user) return; // Block unauthorized actions

        // Reset all questions to 'pending' to ensure only one is live at a time
        await Question.updateMany({}, { status: 'pending' });
        
        const updatedQuestion = await Question.findByIdAndUpdate(
            id, { status: 'answering' }, { new: true }
        );
        io.emit('question-status-change', updatedQuestion);
    });

    socket.on('mark-done', async (id) => {
        if (!socket.user) return; // Block unauthorized actions

        await Question.findByIdAndDelete(id);
        io.emit('question-done', id);
    });

    socket.on('disconnect', () => {
        console.log(`User Disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 5001;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));