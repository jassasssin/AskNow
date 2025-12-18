import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

export default function Login() {
  const [password, setPassword] = useState('');
  const navigate = useNavigate();

  const handleLogin = async () => {
    const res = await fetch('http://localhost:5000/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password })
    });
    
    const data = await res.json();
    if (data.success) {
      localStorage.setItem('token', data.token); // Store JWT
      navigate('/admin'); // Go to Admin Panel
    } else {
      alert('Wrong password!');
    }
  };

  return (
    <div style={{ padding: 20 }}>
      <h2>Moderator Login</h2>
      <input type="password" placeholder="Enter Admin Password" onChange={e => setPassword(e.target.value)} />
      <button onClick={handleLogin}>Login</button>
    </div>
  );
}