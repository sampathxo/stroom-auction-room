import { RouterProvider } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { AuthProvider } from './hooks/AuthProvider';
import { appRouter } from './router';

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RouterProvider router={appRouter} />
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
