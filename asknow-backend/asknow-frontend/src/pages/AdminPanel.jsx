import { useEffect, useState } from 'react';
import io from 'socket.io-client';
import { useNavigate } from 'react-router-dom';

export default function AdminPanel() {
  const [socket, setSocket] = useState(null);
  const [questions, setQuestions] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return navigate('/login'); // Protect Route

    // CONNECT WITH TOKEN
    const newSocket = io('http://localhost:5000', {
      auth: { token } // <--- Sending JWT here
    });

    setSocket(newSocket);

    // ... Copy your existing useEffect listener logic here ...
    newSocket.on('init_questions', (data) => setQuestions(data));
    
    return () => newSocket.disconnect();
  }, [navigate]);

  const markAnswered = (id) => {
    socket.emit('mark_answered', id);
  };

  return (
    <div>
      <h1>Moderator Control Panel</h1>
      {/* Map through questions, but show Answer Buttons */}
      {questions.map(q => (
        <div key={q.id} style={{ border: '1px solid red', margin: 10, padding: 10 }}>
          <h3>{q.text}</h3>
          <p>Votes: {q.votes}</p>
          <button onClick={() => markAnswered(q.id)}>Mark as Done</button>
        </div>
      ))}
    </div>
  );
}