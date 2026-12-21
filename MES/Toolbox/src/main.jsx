import './shared/utils/browserCompat'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './app/App'
import './index.css'
import { installChunkErrorHandlers } from './shared/utils/chunkRecovery'

installChunkErrorHandlers();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
