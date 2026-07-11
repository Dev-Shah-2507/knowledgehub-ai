import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import uploadRoutes from './routes/upload.js';
import chatRoutes from './routes/chat.js';
import debugRoutes from './routes/debugChunk.js';
import summaryRoutes from './routes/summary.js';
import documentRoutes from './routes/documents.js';
import authRoutes from './routes/auth.js';
import cookieParser from "cookie-parser";
import mongoose from 'mongoose';

const result = dotenv.config();
console.log("hi");
console.log(result);
console.log(process.env.GOOGLE_API_KEY);

await mongoose.connect("mongodb://127.0.0.1:27017/Learning_assistant_DB")
    .then(() => console.log("✅ MongoDB Connected (Learning Assistant_DB)"))
    .catch(err => console.log(err));

const app = express();
app.use(cookieParser())
app.use(express.json());

app.use(cors({
    origin: "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "DELETE"], // Update this line
    credentials: true
}));

app.use('/api/auth', authRoutes);

app.use('/upload', uploadRoutes);
app.use('/chat', chatRoutes);
app.use('/debug', debugRoutes);
app.use('/summary', summaryRoutes);
app.use('/documents', documentRoutes);

const PORT = process.env.PORT || 3000;

app.get("/", (req, res) => {
    res.send("Backend is running 🚀");
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`Phase 0 & 1: API and Routes Initialized`);
});