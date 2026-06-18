import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

if (typeof window !== 'undefined') {
  const originalPrompt = window.prompt;
  window.prompt = (message, defaultValue) => {
    console.log('Mocked prompt:', message);
    const msg = String(message).toLowerCase();
    if (msg.includes('chia sẻ') || msg.includes('suitability')) {
      return 'S1';
    }
    if (msg.includes('xuất bản')) {
      return 'A1';
    }
    if (msg.includes('từ chối')) {
      return 'Không đạt yêu cầu (Mocked)';
    }
    return originalPrompt ? originalPrompt(message, defaultValue) : (defaultValue || '');
  };

  window.confirm = (message) => {
    console.log('Mocked confirm:', message);
    return true; // Auto-confirm
  };
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
