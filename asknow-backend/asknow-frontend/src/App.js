import React, { useState, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, useNavigate, Link } from 'react-router-dom';
import io from 'socket.io-client';
import axios from 'axios';
import './App.css';

// --- COMPONENT 1: LOGIN PAGE ---
function Login() {
  const [password, setPassword] = useState("");
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      // Authenticate via REST API to receive a token
      const res = await axios.post("http://localhost:5001/api/login", { password });
      
      if (res.data.success) {
        // Persist token in LocalStorage to maintain session across refreshes
        localStorage.setItem("token", res.data.token);
        navigate("/admin"); 
      }
    } catch (err) {
      alert("Invalid Password");
    }
  };

  return (
    <div className="App">
      <header className="header"><h1>🔒 Moderator Login</h1></header>
      <div className="container">
        <div className="input-section">
          <form onSubmit={handleLogin}>
            <input 
              type="password" 
              placeholder="Enter Admin Password" 
              value={password} 
              onChange={e => setPassword(e.target.value)} 
            />
            <button type="submit" className="login-btn">Login</button>
          </form>
        </div>
      </div>
    </div>
  );
}

// --- COMPONENT 2: THE MAIN BOARD ---
function QuestionsBoard({ isAdmin }) {
  // State management for data, inputs, and UI animations
  const [questions, setQuestions] = useState([]);
  const [newQuestion, setNewQuestion] = useState("");
  const [exitingIds, setExitingIds] = useState([]); // Tracks items currently animating out
  const [socket, setSocket] = useState(null); 
  const navigate = useNavigate();

  // Initialize socket connection and event listeners on mount
  useEffect(() => {
    let newSocket;

    if (isAdmin) {
      const token = localStorage.getItem("token");
      if (!token) {
        navigate("/login"); // Redirect if not authenticated
        return;
      }
      // Pass the JWT token in the handshake 'auth' object for the server to verify
      newSocket = io("http://localhost:5001", {
        auth: { token: token } 
      });
    } else {
      // Guests connect without a token
      newSocket = io("http://localhost:5001");
    }

    setSocket(newSocket);

    // --- Socket Event Listeners ---
    
    // Update state when a new question is broadcasted
    newSocket.on("new-question", (question) => {
      setQuestions((prev) => [...prev, question]);
    });

    // Update specific question vote count and re-sort the list
    newSocket.on("vote-update", (updatedQuestion) => {
      setQuestions((prev) => {
        const newList = prev.map((q) => 
          q._id === updatedQuestion._id ? updatedQuestion : q
        );
        return newList.sort((a, b) => b.votes - a.votes);
      });
    });

    // Handle status changes (Live Answering)
    newSocket.on("question-status-change", (updatedQuestion) => {
       setQuestions((prev) => prev.map((q) => {
           if (q._id === updatedQuestion._id) return updatedQuestion;
           // Ensure only one question is 'answering' at a time
           return { ...q, status: 'pending' }; 
       }));
    });

    // Handle question removal with animation delay
    newSocket.on("question-done", (id) => {
      setExitingIds((prev) => [...prev, id]); // Trigger CSS animation
      setTimeout(() => {
        // Remove from DOM after animation completes (800ms)
        setQuestions((prev) => prev.filter((q) => q._id !== id));
        setExitingIds((prev) => prev.filter((eid) => eid !== id));
      }, 800);
    });

    // Initial data fetch via REST API
    fetchQuestions(); 

    // Cleanup: Disconnect socket when component unmounts
    return () => newSocket.disconnect();
  }, [isAdmin, navigate]);

  const fetchQuestions = async () => {
    const res = await axios.get("http://localhost:5001/api/questions");
    setQuestions(res.data);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newQuestion) return;
    await axios.post("http://localhost:5001/api/questions", { text: newQuestion });
    setNewQuestion("");
  };

  // Wrapper to safely emit socket events if connection exists
  const emitEvent = (event, data) => {
    if (socket) socket.emit(event, data);
  };

  return (
    <div className="App">
      <header className="header">
        <h1>{isAdmin ? "Admin Panel 🛡️" : "AskNow 🎤"}</h1>
        <p>Live Q&A Platform</p>
        {!isAdmin && (
          <Link to="/login" className="moderator-link">
            Moderator Login →
          </Link>
        )}
      </header>

      <div className="container">
        {/* Input is hidden for Admins */}
        {!isAdmin && (
          <div className="input-section">
            <form onSubmit={handleSubmit}>
              <input 
                type="text" 
                placeholder="Ask a question..." 
                value={newQuestion}
                onChange={(e) => setNewQuestion(e.target.value)}
              />
              <button type="submit">Submit</button>
            </form>
          </div>
        )}

        <div className="questions-list">
          {questions.map((q) => (
            <div 
              key={q._id} 
              className={`question-card 
                ${q.status === 'answering' ? 'answering' : ''} 
                ${exitingIds.includes(q._id) ? 'baam-exit' : ''}`
              }
            >
              {q.status === 'answering' && <div className="live-badge">🔴 LIVE ANSWERING</div>}

              <div className="vote-box">
                <button onClick={() => emitEvent("upvote-question", q._id)}>⏏</button>
                <span>{q.votes}</span>
              </div>
              
              <div className="question-text">
                <p>{q.text}</p>
              </div>

              {/* Admin Control Buttons */}
              {isAdmin && (
                <div className="host-controls">
                  {q.status !== 'answering' && (
                      <button className="btn-answer" onClick={() => emitEvent("mark-answering", q._id)}>Answer</button>
                  )}
                  {q.status === 'answering' && (
                      <button className="btn-done" onClick={() => emitEvent("mark-done", q._id)}>DONE ✔</button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// --- COMPONENT 3: APP ROUTER ---
// Handles client-side routing between Guest and Admin views
function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<QuestionsBoard isAdmin={false} />} />
        <Route path="/login" element={<Login />} />
        <Route path="/admin" element={<QuestionsBoard isAdmin={true} />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;