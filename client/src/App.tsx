import { Routes, Route } from 'react-router-dom';
import { SessionListPage } from './pages/SessionListPage';
import { SessionDetailPage } from './pages/SessionDetailPage';

function App() {
  return (
    <Routes>
      <Route path="/" element={<SessionListPage />} />
      <Route path="/session/:id" element={<SessionDetailPage />} />
    </Routes>
  );
}

export default App;
