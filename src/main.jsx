import React from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root.jsx';
import Guard from './components/Guard.jsx';
import './styles.css';
import './login.css';

createRoot(document.getElementById('root')).render(<Guard><Root /></Guard>);
