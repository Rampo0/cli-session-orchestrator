// client/src/components/Terminal.tsx
import { forwardRef, useImperativeHandle, useEffect, useRef } from 'react';
import { Terminal as XTerm } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import '@xterm/xterm/css/xterm.css';
import { useSessionStore } from '../store/sessionStore';

interface TerminalProps {
  onInput: (data: string) => void;
  onResize: (cols: number, rows: number) => void;
}

export const Terminal = forwardRef<TerminalHandle, TerminalProps>(
  ({ onInput, onResize }, ref) => {
    const terminalRef = useRef<HTMLDivElement>(null);
    const xtermRef = useRef<XTerm | null>(null);
    const fitAddonRef = useRef<FitAddon | null>(null);
    const onInputRef = useRef(onInput);
    const onResizeRef = useRef(onResize);
    const sessionId = useSessionStore(state => state.sessionId);

    // Keep callback refs up to date without re-running the effect
    onInputRef.current = onInput;
    onResizeRef.current = onResize;

    useEffect(() => {
      if (!terminalRef.current || xtermRef.current) return;

      // Create terminal
      const xterm = new XTerm({
        cursorBlink: true,
        fontSize: 14,
        fontFamily: 'Monaco, Menlo, "Courier New", monospace',
        theme: {
          background: '#1e1e1e',
          foreground: '#ffffff',
          cursor: '#ffffff',
          selectionBackground: 'rgba(255, 255, 255, 0.3)'
        },
        scrollback: 10000
      });

      // Addons
      const fitAddon = new FitAddon();
      const webLinksAddon = new WebLinksAddon();

      xterm.loadAddon(fitAddon);
      xterm.loadAddon(webLinksAddon);

      // Open terminal
      xterm.open(terminalRef.current);

      // Fit after open — use requestAnimationFrame to ensure layout is ready
      requestAnimationFrame(() => {
        fitAddon.fit();
        onResizeRef.current(xterm.cols, xterm.rows);
      });

      // Handle input
      xterm.onData((data) => {
        onInputRef.current(data);
      });

      // Handle resize
      const handleResize = () => {
        try {
          fitAddon.fit();
          onResizeRef.current(xterm.cols, xterm.rows);
        } catch (e) {
          // Ignore fit errors during resize
        }
      };

      window.addEventListener('resize', handleResize);

      // Store refs
      xtermRef.current = xterm;
      fitAddonRef.current = fitAddon;

      return () => {
        window.removeEventListener('resize', handleResize);
        xterm.dispose();
        xtermRef.current = null;
        fitAddonRef.current = null;
      };
    }, []); // Empty deps — only run once on mount

    // Focus terminal when session is ready
    useEffect(() => {
      if (sessionId && xtermRef.current) {
        xtermRef.current.focus();
      }
    }, [sessionId]);

    // Expose write method
    useImperativeHandle(ref, () => ({
      write: (data: string) => {
        if (xtermRef.current) {
          xtermRef.current.write(data);
        }
      }
    }), []);

    return <div ref={terminalRef} style={{ width: '100%', height: '100%' }} />;
  }
);

// Export write function for use in App
export type TerminalHandle = {
  write: (data: string) => void;
};
