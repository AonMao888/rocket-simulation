import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import Rules from './pages/Rules.jsx';
import Display from './pages/Display.jsx';
import Embedded from './pages/Embedded.jsx';

const EMBEDDED = [
  { path: 'studio', title: 'Student Engineering Studio', file: 'student.html' },
  { path: 'judge', title: 'Judge Mission Console', file: 'judge.html' },
  { path: 'train', title: 'Practice Sandbox', file: 'train.html' },
  { path: 'tutorial', title: 'Flight School', file: 'tutorial.html' },
  { path: 'checkin', title: 'Submission Check-In', file: 'checkin.html' },
  { path: 'certificates', title: 'Certificate Desk', file: 'certificates.html' },
  { path: 'debrief', title: 'Team Debrief', file: 'debrief.html' }
];

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="rules" element={<Rules />} />
        <Route path="display" element={<Display />} />
        {EMBEDDED.map((page) => (
          <Route
            key={page.path}
            path={page.path}
            element={<Embedded title={page.title} file={page.file} />}
          />
        ))}
        <Route
          path="*"
          element={(
            <div className="doc-page">
              <h1>404</h1>
              <p className="tut-hint">This console page does not exist.</p>
            </div>
          )}
        />
      </Route>
    </Routes>
  );
}
