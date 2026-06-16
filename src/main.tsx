import { StrictMode, Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#FDFCFB] flex flex-col items-center justify-center p-6 font-sans">
          <div className="max-w-lg w-full rounded-2xl border border-red-200 bg-red-50/50 p-6 text-left">
            <h1 className="text-xl font-bold text-red-800 mb-2">Something went wrong</h1>
            <pre className="text-sm text-red-700 whitespace-pre-wrap break-words overflow-auto max-h-60">
              {this.state.error.message}
            </pre>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700"
            >
              Try again
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById('root')!;

async function mountApp() {
  try {
    const { default: App } = await import('./App.tsx');
    createRoot(root).render(
      <StrictMode>
        <ErrorBoundary>
          <App />
        </ErrorBoundary>
      </StrictMode>,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    root.innerHTML = `
      <div style="min-height:100vh;background:#FDFCFB;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1.5rem;font-family:system-ui,sans-serif">
        <div style="max-width:32rem;width:100%;border-radius:1rem;border:1px solid #fecaca;background:rgba(254,226,226,0.5);padding:1.5rem;text-align:left">
          <h1 style="font-size:1.25rem;font-weight:700;color:#991b1b;margin-bottom:0.5rem">Failed to load app</h1>
          <pre style="font-size:0.875rem;color:#b91c1c;white-space:pre-wrap;word-break:break-word;overflow:auto;max-height:15rem">${escapeHtml(message)}</pre>
          <p style="margin-top:0.5rem;font-size:0.875rem;color:#4b5563">Check the browser console for more details.</p>
        </div>
      </div>
    `;
    console.error('App load error:', err);
  }
}

function escapeHtml(s: string): string {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

mountApp();
