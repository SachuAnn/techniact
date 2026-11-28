import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { AppRoutes } from './AppRoutes.jsx'
import './style.css'

const root = document.getElementById('root')
createRoot(root).render(<BrowserRouter><AppRoutes /></BrowserRouter>)
